export const PLAYER_DELETION_CHANNEL = "rogueish-player-deletion";
export const PLAYER_DELETION_MARKER_KEY = "rogueish.playerDeletionPending";

export interface PlayerDeletionMarker {
  playerKey: string;
  attemptId: string;
}

export type PlayerDeletionMessageType = "started" | "committed" | "aborted" | "unconfirmed";

export interface PlayerDeletionMessage {
  type: PlayerDeletionMessageType;
  playerKey: string;
  attemptId: string;
  playerId?: string | null;
  error?: string | null;
}

export function newPlayerDeletionAttemptId(): string {
  return crypto.randomUUID();
}

export function parsePlayerDeletionMarker(raw: string | null): PlayerDeletionMarker | null {
  if (raw === null) {
    return null;
  }

  try {
    const marker = JSON.parse(raw) as Partial<PlayerDeletionMarker>;

    if (typeof marker.playerKey === "string" && typeof marker.attemptId === "string") {
      return { playerKey: marker.playerKey, attemptId: marker.attemptId };
    }
  } catch {
    // Fall through to a marker with no usable key so callers can keep the identity paused.
  }

  return { playerKey: "", attemptId: "" };
}

export function loadPlayerDeletionMarker(): PlayerDeletionMarker | null {
  return parsePlayerDeletionMarker(window.localStorage.getItem(PLAYER_DELETION_MARKER_KEY));
}

export function storePlayerDeletionMarker(marker: PlayerDeletionMarker): void {
  window.localStorage.setItem(PLAYER_DELETION_MARKER_KEY, JSON.stringify(marker));
}

export function clearPlayerDeletionMarker(): void {
  window.localStorage.removeItem(PLAYER_DELETION_MARKER_KEY);
}

export function parsePlayerDeletionMessage(data: unknown): PlayerDeletionMessage | null {
  if (typeof data !== "object" || data === null) {
    return null;
  }

  const message = data as Partial<PlayerDeletionMessage>;

  if (
    (message.type === "started" ||
      message.type === "committed" ||
      message.type === "aborted" ||
      message.type === "unconfirmed") &&
    typeof message.playerKey === "string" &&
    typeof message.attemptId === "string"
  ) {
    return {
      type: message.type,
      playerKey: message.playerKey,
      attemptId: message.attemptId,
      ...(typeof message.playerId === "string" || message.playerId === null
        ? { playerId: message.playerId }
        : {}),
      ...(typeof message.error === "string" || message.error === null
        ? { error: message.error }
        : {}),
    };
  }

  return null;
}
