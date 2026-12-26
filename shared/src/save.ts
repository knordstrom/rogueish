export const SAVE_SCHEMA_VERSION = 2;
export const LEGACY_SAVE_SCHEMA_VERSION = 1;
export const GENERATOR_VERSION = 4;
export const CONTENT_VERSION = 4;

export interface SaveEnvelope<TGame = unknown> {
  schemaVersion: number;
  generatorVersion: number;
  contentVersion: number;
  savedAt: string;
  game: TGame;
}

export type SaveEnvelopeValidation =
  { ok: true; save: SaveEnvelope } | { ok: false; error: string };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateSaveEnvelope(value: unknown): SaveEnvelopeValidation {
  if (!record(value)) {
    return { ok: false, error: "save envelope is not an object" };
  }

  if (
    value.schemaVersion !== SAVE_SCHEMA_VERSION ||
    value.generatorVersion !== GENERATOR_VERSION ||
    value.contentVersion !== CONTENT_VERSION ||
    typeof value.savedAt !== "string"
  ) {
    return { ok: false, error: "save envelope versions are unsupported" };
  }

  const game = value.game;

  if (!record(game) || !record(game.areas) || !record(game.cavePlan)) {
    return { ok: false, error: "save game data is invalid" };
  }

  const valid =
    Number.isInteger(game.seed) &&
    (game.seed as number) >= 0 &&
    typeof game.currentArea === "string" &&
    record(game.player) &&
    Number.isInteger(game.player.x) &&
    Number.isInteger(game.player.y) &&
    Array.isArray(game.visible) &&
    game.visible.every((seen) => typeof seen === "boolean") &&
    Number.isInteger(game.turns) &&
    (game.turns as number) >= 0 &&
    Array.isArray(game.visited) &&
    game.visited.every((areaId) => typeof areaId === "string") &&
    Array.isArray(game.inventory) &&
    record(game.equipment) &&
    record(game.groundItems);

  if (!valid) {
    return { ok: false, error: "save game state is invalid" };
  }

  return { ok: true, save: value as unknown as SaveEnvelope };
}
