import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearActiveSlotId,
  clearPlayerKey,
  closeTabIdentityChannel,
  generatePlayerKey,
  getOrCreatePlayerKey,
  loadActiveSlotId,
  loadPlayerKey,
  newIdempotencyKey,
  resolveClientInstanceId,
  storeActiveSlotId,
  storePlayerKey,
} from "../../src/platform/identity";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  closeTabIdentityChannel();
});

describe("player identity", () => {
  it("generates high-entropy reusable codes and stores them", () => {
    const first = generatePlayerKey();
    const second = generatePlayerKey();

    expect(first.length).toBeGreaterThan(32);
    expect(first).not.toBe(second);
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());

    expect(loadPlayerKey()).toBeNull();
    storePlayerKey(first);
    expect(loadPlayerKey()).toBe(first);
    clearPlayerKey();
    expect(loadPlayerKey()).toBeNull();
    storePlayerKey(first);

    window.localStorage.clear();
    const created = getOrCreatePlayerKey();
    expect(getOrCreatePlayerKey()).toBe(created);
    expect(loadPlayerKey()).toBe(created);
  });

  it("stores an active slot id and resolves a stable tab instance", async () => {
    storeActiveSlotId("slot-1");
    expect(loadActiveSlotId()).toBe("slot-1");
    clearActiveSlotId();
    expect(loadActiveSlotId()).toBeNull();

    window.sessionStorage.setItem("rogueish.clientInstance", "tab-existing");
    const resolved = await resolveClientInstanceId();
    expect(resolved).toBe("tab-existing");
    expect(await resolveClientInstanceId()).toBe("tab-existing");
  });
});

describe("tab identity handshake", () => {
  it("regenerates when a live tab denies the inherited instance id", async () => {
    window.sessionStorage.setItem("rogueish.clientInstance", "id-old");
    const denier = new BroadcastChannel("rogueish-tab-identity");
    denier.onmessage = (event) => {
      const data = event.data as { type?: string; nonce?: string } | null;

      if (data?.type === "claim" && typeof data.nonce === "string") {
        denier.postMessage({ type: "deny", to: data.nonce });
      }
    };

    try {
      const id = await resolveClientInstanceId();
      expect(id).not.toBe("id-old");
      expect(window.sessionStorage.getItem("rogueish.clientInstance")).toBe(id);
    } finally {
      denier.close();
      closeTabIdentityChannel();
    }
  });

  it("ignores non-object messages and denies a later claim for its settled id", async () => {
    const id = await resolveClientInstanceId();
    const probe = new BroadcastChannel("rogueish-tab-identity");
    const nonce = "probe-nonce";
    let denied = false;

    probe.onmessage = (event) => {
      const data = event.data as { type?: string; to?: string } | null;

      if (data?.type === "deny" && data.to === nonce) {
        denied = true;
      }
    };

    try {
      probe.postMessage(null);
      probe.postMessage({ type: "claim", id, nonce });
      await new Promise((resolve) => setTimeout(resolve, 80));
      expect(denied).toBe(true);
    } finally {
      probe.close();
      closeTabIdentityChannel();
    }
  });

  it("falls back when BroadcastChannel is unavailable", async () => {
    window.sessionStorage.setItem("rogueish.clientInstance", "id-local");
    vi.stubGlobal("BroadcastChannel", undefined);

    try {
      expect(await resolveClientInstanceId()).toBe("id-local");
    } finally {
      vi.unstubAllGlobals();
      closeTabIdentityChannel();
    }
  });
});
