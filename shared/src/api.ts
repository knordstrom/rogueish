import type { SaveEnvelope } from "./save.js";

export const IDEMPOTENCY_HEADER = "idempotency-key";

export const DEFAULT_MAX_SLOTS = 8;
export const DEFAULT_MAX_SNAPSHOT_BYTES = 2_000_000;
export const DEFAULT_MAX_TOTAL_BYTES = 8_000_000;
export const DEFAULT_LEASE_TTL_MS = 30_000;

export interface PlayerRequest {
  key: string;
}

export interface PlayerResponse {
  playerId: string;
}

export interface DeletePlayerResponse {
  deleted: true;
  playerId: string;
}

export interface GameLimits {
  maxSlots: number;
  maxSnapshotBytes: number;
  maxTotalBytes: number;
  leaseTtlMs: number;
}

export interface SlotSummary {
  id: string;
  label: string;
  seed: number;
  turn: number;
  area: string;
  characterName?: string;
  calling?: string;
  classRank?: number;
  classStage?: number;
  level?: number;
  act?: number;
  revision: number;
  schemaVersion: number;
  generatorVersion: number;
  contentVersion: number;
  createdAt: string;
  updatedAt: string;
  lastPlayedAt: string | null;
  leased: boolean;
}

export interface LeaseInfo {
  slotId: string;
  fencingToken: number;
  expiresAt: number;
  clientInstanceId: string;
}

export interface ListGamesResponse {
  slots: SlotSummary[];
  lease: LeaseInfo | null;
  limits: GameLimits;
}

export interface CreateGameRequest {
  label: string;
  snapshot: SaveEnvelope;
}

export interface CreateGameResponse {
  slot: SlotSummary;
}

export interface LoadGameResponse {
  slot: SlotSummary;
  snapshot: SaveEnvelope;
}

export interface SaveGameRequest {
  expectedRevision: number;
  fencingToken: number;
  clientInstanceId: string;
  snapshot: SaveEnvelope;
}

export interface SaveGameResponse {
  slot: SlotSummary;
}

export type LeaseAction = "acquire" | "heartbeat" | "release" | "takeover";

export interface LeaseRequest {
  action: LeaseAction;
  clientInstanceId: string;
  fencingToken?: number;
}

export interface LeaseResponse {
  lease: LeaseInfo | null;
}

export interface SwitchGameRequest {
  fromSlotId: string | null;
  expectedRevision?: number;
  fencingToken?: number;
  clientInstanceId: string;
  snapshot?: SaveEnvelope;
}

export interface SwitchGameResponse {
  savedSlot: SlotSummary | null;
  targetSlot: SlotSummary;
  lease: LeaseInfo;
}

export interface DeleteGameRequest {
  expectedRevision: number;
  clientInstanceId: string;
  fencingToken?: number;
}

export interface DeleteGameResponse {
  deleted: true;
  slotId: string;
}

export interface ApiError {
  error: string;
  code: string;
}
