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
