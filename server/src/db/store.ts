import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { DatabaseSync as DatabaseSyncType } from "node:sqlite";
import type { GameLimits, LeaseInfo, SlotSummary } from "@rogueish/shared";
import { createHash } from "node:crypto";

const { DatabaseSync } = process.getBuiltinModule("node:sqlite");

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface SlotRow {
  id: string;
  player_id: string;
  label: string;
  seed: number;
  turn: number;
  area: string;
  snapshot: string;
  schema_version: number;
  generator_version: number;
  content_version: number;
  revision: number;
  created_at: string;
  updated_at: string;
  last_played_at: string | null;
}

interface LeaseRow {
  player_id: string;
  slot_id: string | null;
  session_id: string | null;
  client_instance_id: string | null;
  fencing_token: number;
  expires_at: number;
  updated_at: string;
}

export interface SessionRecord {
  playerId: string;
  sessionId: string;
}

export interface IdempotencyRecord {
  method: string;
  path: string;
  statusCode: number;
  bodyJson: string;
}

export interface StoreOptions {
  path: string;
  maxSlots: number;
  maxSnapshotBytes: number;
  maxTotalBytes: number;
  leaseTtlMs: number;
  now: () => number;
}

const MIGRATIONS: ReadonlyArray<{ version: number; sql: string }> = [
  {
    version: 1,
    sql: `
      CREATE TABLE players (
        id TEXT PRIMARY KEY,
        key_hash TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL
      );
      CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        player_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
      );
      CREATE TABLE slots (
        id TEXT PRIMARY KEY,
        player_id TEXT NOT NULL,
        label TEXT NOT NULL,
        seed INTEGER NOT NULL,
        turn INTEGER NOT NULL,
        area TEXT NOT NULL,
        snapshot TEXT NOT NULL,
        schema_version INTEGER NOT NULL,
        generator_version INTEGER NOT NULL,
        content_version INTEGER NOT NULL,
        revision INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_played_at TEXT,
        FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
      );
      CREATE INDEX slots_player_id ON slots(player_id);
      CREATE TABLE leases (
        player_id TEXT PRIMARY KEY,
        slot_id TEXT,
        session_id TEXT,
        client_instance_id TEXT,
        fencing_token INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
      );
      CREATE TABLE idempotency (
        player_id TEXT NOT NULL,
        key TEXT NOT NULL,
        method TEXT NOT NULL,
        path TEXT NOT NULL,
        status_code INTEGER NOT NULL,
        body_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (player_id, key),
        FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
      );
    `,
  },
];

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function asSlotRow(value: unknown): SlotRow {
  return value as SlotRow;
}

function asLeaseRow(value: unknown): LeaseRow {
  return value as LeaseRow;
}

export class SaveStore {
  readonly database: DatabaseSyncType;
  readonly options: StoreOptions;
  readonly limits: GameLimits;

  constructor(options: StoreOptions) {
    this.options = options;
    this.limits = {
      maxSlots: options.maxSlots,
      maxSnapshotBytes: options.maxSnapshotBytes,
      maxTotalBytes: options.maxTotalBytes,
      leaseTtlMs: options.leaseTtlMs,
    };

    if (options.path !== ":memory:") {
      mkdirSync(dirname(options.path), { recursive: true });
    }

    this.database = new DatabaseSync(options.path);
    this.database.exec("PRAGMA busy_timeout = 5000;");
    this.database.exec("PRAGMA foreign_keys = ON;");

    if (options.path !== ":memory:") {
      const mode = this.database.prepare("PRAGMA journal_mode").get() as {
        journal_mode: string;
      };

      if (mode.journal_mode.toLowerCase() !== "wal") {
        this.database.exec("PRAGMA journal_mode = WAL;");
      }
    }

    this.migrate();
  }

  private migrate(): void {
    this.database.exec(
      "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);",
    );
    const applied = new Set(
      (
        this.database.prepare("SELECT version FROM schema_migrations").all() as Array<{
          version: number;
        }>
      ).map((row) => row.version),
    );

    for (const migration of MIGRATIONS) {
      if (applied.has(migration.version)) {
        continue;
      }

      this.database.exec("BEGIN");
      try {
        this.database.exec(migration.sql);
        this.database
          .prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)")
          .run(migration.version, this.nowIso());
        this.database.exec("COMMIT");
      } catch (error) {
        this.database.exec("ROLLBACK");
        throw error;
      }
    }
  }

  close(): void {
    this.database.close();
  }

  transaction<T>(work: () => T): T {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.database.exec("COMMIT");
      return result;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }

  nowMs(): number {
    return this.options.now();
  }

  nowIso(): string {
    return new Date(this.nowMs()).toISOString();
  }

  registerPlayer(key: string): string {
    const keyHash = hash(key);
    const existing = this.database
      .prepare("SELECT id FROM players WHERE key_hash = ?")
      .get(keyHash) as { id: string } | undefined;

    if (existing) {
      return existing.id;
    }

    const id = randomUUID();
    this.database
      .prepare("INSERT INTO players (id, key_hash, created_at) VALUES (?, ?, ?)")
      .run(id, keyHash, this.nowIso());
    return id;
  }

  findPlayerId(key: string): string | null {
    const row = this.database
      .prepare("SELECT id FROM players WHERE key_hash = ?")
      .get(hash(key)) as { id: string } | undefined;
    return row?.id ?? null;
  }

  deletePlayer(playerId: string): void {
    this.database.prepare("DELETE FROM players WHERE id = ?").run(playerId);
  }

  createSession(playerId: string): string {
    const token = randomBytes(32).toString("base64url");
    this.database
      .prepare(
        "INSERT INTO sessions (token_hash, player_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
      )
      .run(hash(token), playerId, this.nowIso(), this.nowMs() + SESSION_TTL_MS);
    return token;
  }

  sessionForToken(token: string): SessionRecord | null {
    const tokenHash = hash(token);
    const row = this.database
      .prepare("SELECT player_id, expires_at FROM sessions WHERE token_hash = ?")
      .get(tokenHash) as { player_id: string; expires_at: number } | undefined;

    if (!row) {
      return null;
    }

    if (row.expires_at <= this.nowMs()) {
      this.database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
      return null;
    }

    return { playerId: row.player_id, sessionId: tokenHash };
  }

  listSlotRows(playerId: string): SlotRow[] {
    return (
      this.database
        .prepare(
          `SELECT id, player_id, label, seed, turn, area, snapshot, schema_version,
                  generator_version, content_version, revision, created_at, updated_at,
                  last_played_at
           FROM slots WHERE player_id = ? ORDER BY updated_at DESC, id DESC`,
        )
        .all(playerId) as unknown[]
    ).map(asSlotRow);
  }

  getSlotRow(playerId: string, slotId: string): SlotRow | null {
    const row = this.database
      .prepare(
        `SELECT id, player_id, label, seed, turn, area, snapshot, schema_version,
                generator_version, content_version, revision, created_at, updated_at,
                last_played_at
         FROM slots WHERE player_id = ? AND id = ?`,
      )
      .get(playerId, slotId) as unknown;
    return row ? asSlotRow(row) : null;
  }

  slotCount(playerId: string): number {
    const row = this.database
      .prepare("SELECT COUNT(*) AS count FROM slots WHERE player_id = ?")
      .get(playerId) as { count: number };
    return row.count;
  }

  totalSnapshotBytes(playerId: string): number {
    const rows = this.database
      .prepare("SELECT snapshot FROM slots WHERE player_id = ?")
      .all(playerId) as Array<{ snapshot: string }>;
    return rows.reduce((sum, row) => sum + Buffer.byteLength(row.snapshot, "utf8"), 0);
  }

  insertSlot(input: {
    playerId: string;
    label: string;
    seed: number;
    turn: number;
    area: string;
    snapshot: string;
    schemaVersion: number;
    generatorVersion: number;
    contentVersion: number;
  }): SlotRow {
    const id = randomUUID();
    const now = this.nowIso();
    this.database
      .prepare(
        `INSERT INTO slots (
           id, player_id, label, seed, turn, area, snapshot, schema_version,
           generator_version, content_version, revision, created_at, updated_at, last_played_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      )
      .run(
        id,
        input.playerId,
        input.label,
        input.seed,
        input.turn,
        input.area,
        input.snapshot,
        input.schemaVersion,
        input.generatorVersion,
        input.contentVersion,
        now,
        now,
        now,
      );

    return this.getSlotRow(input.playerId, id)!;
  }

  updateSlotSnapshot(
    playerId: string,
    slotId: string,
    input: {
      label?: string;
      seed: number;
      turn: number;
      area: string;
      snapshot: string;
      schemaVersion: number;
      generatorVersion: number;
      contentVersion: number;
    },
  ): SlotRow {
    const now = this.nowIso();
    this.database
      .prepare(
        `UPDATE slots
         SET label = COALESCE(?, label), seed = ?, turn = ?, area = ?, snapshot = ?,
             schema_version = ?, generator_version = ?, content_version = ?,
             revision = revision + 1, updated_at = ?, last_played_at = ?
         WHERE player_id = ? AND id = ?`,
      )
      .run(
        input.label ?? null,
        input.seed,
        input.turn,
        input.area,
        input.snapshot,
        input.schemaVersion,
        input.generatorVersion,
        input.contentVersion,
        now,
        now,
        playerId,
        slotId,
      );

    return this.getSlotRow(playerId, slotId)!;
  }

  touchLastPlayed(playerId: string, slotId: string): void {
    this.database
      .prepare("UPDATE slots SET last_played_at = ? WHERE player_id = ? AND id = ?")
      .run(this.nowIso(), playerId, slotId);
  }

  deleteSlotRow(playerId: string, slotId: string): void {
    this.database.prepare("DELETE FROM slots WHERE player_id = ? AND id = ?").run(playerId, slotId);
  }

  getLeaseRow(playerId: string): LeaseRow | null {
    const row = this.database
      .prepare(
        `SELECT player_id, slot_id, session_id, client_instance_id, fencing_token,
                expires_at, updated_at
         FROM leases WHERE player_id = ?`,
      )
      .get(playerId) as unknown;
    return row ? asLeaseRow(row) : null;
  }

  activeLeaseRow(playerId: string): LeaseRow | null {
    const lease = this.getLeaseRow(playerId);

    if (!lease || !lease.slot_id || !lease.session_id || lease.expires_at <= this.nowMs()) {
      return null;
    }

    return lease;
  }

  upsertLease(
    playerId: string,
    slotId: string,
    sessionId: string,
    clientInstanceId: string,
    fencingToken: number,
    expiresAt: number,
  ): void {
    this.database
      .prepare(
        `INSERT INTO leases (
           player_id, slot_id, session_id, client_instance_id, fencing_token, expires_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(player_id) DO UPDATE SET
           slot_id = excluded.slot_id,
           session_id = excluded.session_id,
           client_instance_id = excluded.client_instance_id,
           fencing_token = excluded.fencing_token,
           expires_at = excluded.expires_at,
           updated_at = excluded.updated_at`,
      )
      .run(playerId, slotId, sessionId, clientInstanceId, fencingToken, expiresAt, this.nowIso());
  }

  releaseLease(playerId: string): void {
    const lease = this.getLeaseRow(playerId);

    if (!lease) {
      return;
    }

    this.database
      .prepare(
        `UPDATE leases
         SET slot_id = NULL, session_id = NULL, client_instance_id = NULL,
             expires_at = 0, updated_at = ?
         WHERE player_id = ?`,
      )
      .run(this.nowIso(), playerId);
  }

  leaseInfo(playerId: string): LeaseInfo | null {
    const lease = this.activeLeaseRow(playerId);

    if (!lease || !lease.slot_id || !lease.client_instance_id) {
      return null;
    }

    return {
      slotId: lease.slot_id,
      fencingToken: lease.fencing_token,
      expiresAt: lease.expires_at,
      clientInstanceId: lease.client_instance_id,
    };
  }

  slotSummary(row: SlotRow, playerId: string): SlotSummary {
    const lease = this.activeLeaseRow(playerId);
    let character: Record<string, unknown> | null;
    let act = 1;

    try {
      const parsed = JSON.parse(row.snapshot) as {
        game?: {
          character?: Record<string, unknown>;
          act?: unknown;
          quests?: { completed?: unknown };
        };
      };
      character = parsed.game?.character ?? null;
      const completed =
        parsed.game?.quests && Array.isArray(parsed.game.quests.completed)
          ? parsed.game.quests.completed.filter(
              (entry): entry is string => typeof entry === "string",
            )
          : [];

      if (typeof parsed.game?.act === "number") {
        act = parsed.game.act;
      } else if (completed.includes("hold_the_line")) {
        act = 4;
      } else if (completed.includes("current_falters")) {
        act = 3;
      } else if (completed.includes("emberfall")) {
        act = 2;
      }
    } catch {
      character = null;
    }

    return {
      id: row.id,
      label: row.label,
      seed: row.seed,
      turn: row.turn,
      area: row.area,
      characterName: character && typeof character.name === "string" ? character.name : undefined,
      calling: character && typeof character.calling === "string" ? character.calling : undefined,
      classRank:
        character && Number.isInteger(character.classRank)
          ? (character.classRank as number)
          : undefined,
      classStage:
        character && Number.isInteger(character.classStage)
          ? (character.classStage as number)
          : undefined,
      level:
        character && Number.isInteger(character.level) ? (character.level as number) : undefined,
      act,
      revision: row.revision,
      schemaVersion: row.schema_version,
      generatorVersion: row.generator_version,
      contentVersion: row.content_version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      lastPlayedAt: row.last_played_at,
      leased: lease?.slot_id === row.id,
    };
  }

  listGames(playerId: string): { slots: SlotSummary[]; lease: LeaseInfo | null } {
    const slots = this.listSlotRows(playerId).map((row) => this.slotSummary(row, playerId));
    return { slots, lease: this.leaseInfo(playerId) };
  }

  getIdempotency(playerId: string, key: string): IdempotencyRecord | null {
    const row = this.database
      .prepare(
        "SELECT method, path, status_code, body_json FROM idempotency WHERE player_id = ? AND key = ?",
      )
      .get(playerId, key) as
      { method: string; path: string; status_code: number; body_json: string } | undefined;

    return row
      ? {
          method: row.method,
          path: row.path,
          statusCode: row.status_code,
          bodyJson: row.body_json,
        }
      : null;
  }

  putIdempotency(
    playerId: string,
    key: string,
    method: string,
    path: string,
    statusCode: number,
    bodyJson: string,
  ): void {
    this.database
      .prepare(
        `INSERT INTO idempotency (player_id, key, method, path, status_code, body_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(player_id, key) DO NOTHING`,
      )
      .run(playerId, key, method, path, statusCode, bodyJson, this.nowIso());
  }
}
