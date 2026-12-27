const PLAYER_KEY_STORAGE = "rogueish.playerKey";
const ACTIVE_SLOT_STORAGE = "rogueish.activeSlot";
const CLIENT_INSTANCE_STORAGE = "rogueish.clientInstance";
const TAB_CHANNEL = "rogueish-tab-identity";

let resolvedClientInstance: string | null = null;
let tabSettled = false;
let tabChannel: BroadcastChannel | null = null;
const tabNonce = crypto.randomUUID();

function randomId(): string {
  return crypto.randomUUID();
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function generatePlayerKey(): string {
  return `${randomId()}-${randomId()}`;
}

export function loadPlayerKey(): string | null {
  return window.localStorage.getItem(PLAYER_KEY_STORAGE);
}

export function storePlayerKey(key: string): void {
  window.localStorage.setItem(PLAYER_KEY_STORAGE, key);
}

export function clearPlayerKey(): void {
  window.localStorage.removeItem(PLAYER_KEY_STORAGE);
}

export function getOrCreatePlayerKey(): string {
  const existing = loadPlayerKey();

  if (existing) {
    return existing;
  }

  const key = generatePlayerKey();
  storePlayerKey(key);
  return key;
}

export function loadActiveSlotId(): string | null {
  return window.localStorage.getItem(ACTIVE_SLOT_STORAGE);
}

export function storeActiveSlotId(slotId: string): void {
  window.localStorage.setItem(ACTIVE_SLOT_STORAGE, slotId);
}

export function clearActiveSlotId(): void {
  window.localStorage.removeItem(ACTIVE_SLOT_STORAGE);
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function initialClientInstance(): string {
  const existing = window.sessionStorage.getItem(CLIENT_INSTANCE_STORAGE);

  if (existing) {
    return existing;
  }

  const id = randomId();
  window.sessionStorage.setItem(CLIENT_INSTANCE_STORAGE, id);
  return id;
}

/**
 * Each tab gets a stable instance id across reloads. A window.open clone inherits
 * sessionStorage, so the tabs run a BroadcastChannel claim/deny handshake before
 * syncing; the newcomer gets a fresh id and the old tab discovers the race when
 * its lease is taken over.
 */
export async function resolveClientInstanceId(): Promise<string> {
  if (resolvedClientInstance) {
    return resolvedClientInstance;
  }

  let id = initialClientInstance();

  if (typeof BroadcastChannel === "undefined") {
    resolvedClientInstance = id;
    return id;
  }

  const channel = new BroadcastChannel(TAB_CHANNEL);
  tabChannel = channel;
  const nonce = tabNonce;
  let denied = false;

  channel.onmessage = (event: MessageEvent<unknown>) => {
    const data = event.data;

    if (typeof data !== "object" || data === null) {
      return;
    }

    const message = data as { type?: unknown; id?: unknown; nonce?: unknown; to?: unknown };

    if (message.type === "claim" && message.id === id && typeof message.nonce === "string") {
      if (tabSettled && message.nonce !== nonce) {
        channel.postMessage({ type: "deny", id, to: message.nonce });
      }
    } else if (message.type === "deny" && message.to === nonce) {
      denied = true;
    }
  };

  channel.postMessage({ type: "claim", id, nonce });
  await wait(80);

  if (denied) {
    id = randomId();
    window.sessionStorage.setItem(CLIENT_INSTANCE_STORAGE, id);
    denied = false;
    channel.postMessage({ type: "claim", id, nonce });
    await wait(60);
  }

  tabSettled = true;
  channel.postMessage({ type: "claim", id, nonce });
  await wait(60);

  if (denied) {
    id = randomId();
    window.sessionStorage.setItem(CLIENT_INSTANCE_STORAGE, id);
  }

  resolvedClientInstance = id;
  return id;
}

export function closeTabIdentityChannel(): void {
  tabChannel?.close();
  tabChannel = null;
  resolvedClientInstance = null;
  tabSettled = false;
}
