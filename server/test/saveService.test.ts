import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import {
  CONTENT_VERSION,
  GENERATOR_VERSION,
  I5_SAVE_SCHEMA_VERSION,
  I6_SAVE_SCHEMA_VERSION,
  I7_SAVE_SCHEMA_VERSION,
  I13_SAVE_SCHEMA_VERSION,
  I16_SAVE_SCHEMA_VERSION,
  IDEMPOTENCY_HEADER,
  PREVIOUS_SAVE_SCHEMA_VERSION,
  SAVE_SCHEMA_VERSION,
} from "@rogueish/shared";
import type { DeletePlayerResponse, SaveEnvelope, SlotSummary } from "@rogueish/shared";
import { buildApp } from "../src/app.js";

type App = ReturnType<typeof buildApp>;

interface Client {
  key: string;
  playerId: string;
  cookie: string;
}

const cleanups: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()!();
  }
});

function tempDatabase(): string {
  const directory = mkdtempSync(join(tmpdir(), "rogueish-save-"));
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  return join(directory, "save.sqlite");
}

function testApp(options: Parameters<typeof buildApp>[0] = {}): { app: App; dbPath: string } {
  const dbPath = options.dbPath ?? tempDatabase();
  const app = buildApp({ ...options, dbPath });
  cleanups.push(() => app.close());
  return { app, dbPath };
}

function cookieFrom(response: { headers: Record<string, unknown> }): string {
  const header = response.headers["set-cookie"];
  const value = Array.isArray(header) ? header[0] : header;

  if (typeof value !== "string") {
    throw new Error("response did not set a session cookie");
  }

  return value.split(";")[0]!;
}

function snapshot(padding = 0, turn = 0): SaveEnvelope {
  const game: Record<string, unknown> = {
    seed: 12345,
    areas: { town: { map: { name: "Millbrook" } } },
    currentArea: "town",
    player: { x: 1, y: 1 },
    visible: [true],
    turns: turn,
    visited: ["town"],
    cavePlan: { entry: "cave-1", mainCount: 1, levels: {} },
    inventory: [],
    equipment: { weapon: null, body: null, light: null, charm: null },
    groundItems: { town: [] },
    advancementVersion: 4,
    character: {
      level: 1,
      xp: 0,
      hp: 20,
      maxHp: 20,
      insight: 1,
      kills: 0,
      name: "Wanderer",
      calling: "scholar",
      classRank: 1,
      classStage: 1,
      classXp: 0,
      specialization: null,
      abilities: {
        strength: { value: 10, practice: 0 },
        dexterity: { value: 10, practice: 0 },
        agility: { value: 10, practice: 0 },
        speed: { value: 10, practice: 0 },
        healthiness: { value: 10, practice: 0 },
        musicality: { value: 10, practice: 0 },
        intelligence: { value: 10, practice: 0 },
        wisdom: { value: 10, practice: 0 },
        luck: { value: 10, practice: 0 },
        charisma: { value: 10, practice: 0 },
        looks: { value: 10, practice: 0 },
      },
      skills: {
        cooking: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        alchemy: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        electronics: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        enchanting: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        weaponsmithing: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        projectile_crafting: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        melee: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        ranged: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        defense: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        athletics: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        stealth: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        lore: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        persuasion: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        performance: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
        survival: { level: 1, practice: 0, picks: { regular: {}, insight: [] } },
      },
    },
    clock: { day: 1, timestamp: Date.UTC(2026, 0, 1) / 1000 },
    monsters: { town: [] },
    restLocked: false,
    sneaking: false,
    sprintRecovery: false,
    portalActive: true,
    coins: 0,
    ending: null,
    flags: {},
    npcs: {},
    quests: { accepted: {}, completed: [], tracked: null },
    dialogue: null,
    vendorOpen: null,
    vendorSales: {},
    deathCause: null,
    log: [],
    playLog: [],
  };

  if (padding > 0) {
    game.padding = "x".repeat(padding);
  }

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    generatorVersion: GENERATOR_VERSION,
    contentVersion: CONTENT_VERSION,
    savedAt: "2026-12-26T00:00:00.000Z",
    game,
  };
}

function legacyV2Snapshot(): Record<string, unknown> {
  const current = snapshot().game as Record<string, unknown>;
  const game = { ...current };

  for (const key of [
    "advancementVersion",
    "character",
    "clock",
    "monsters",
    "restLocked",
    "sneaking",
    "sprintRecovery",
    "deathCause",
    "log",
  ]) {
    delete game[key];
  }

  return {
    schemaVersion: I5_SAVE_SCHEMA_VERSION,
    generatorVersion: 4,
    contentVersion: 4,
    savedAt: "2026-12-26T00:00:00.000Z",
    game,
  };
}

function legacyI6Snapshot(): Record<string, unknown> {
  const current = snapshot().game as Record<string, unknown>;
  const game = { ...current };
  const character = { ...(current.character as Record<string, unknown>) };
  delete character.abilities;
  delete character.name;
  delete character.calling;
  delete character.classRank;
  delete character.classStage;
  delete character.classXp;
  delete character.specialization;
  delete character.skills;
  game.character = character;
  game.advancementVersion = 1;
  delete game.sneaking;
  delete game.sprintRecovery;
  delete game.portalActive;
  delete game.coins;
  delete game.flags;
  delete game.npcs;
  delete game.quests;
  delete game.dialogue;
  delete game.vendorOpen;
  delete game.vendorSales;

  return {
    schemaVersion: I6_SAVE_SCHEMA_VERSION,
    generatorVersion: 5,
    contentVersion: 5,
    savedAt: "2026-12-26T00:00:00.000Z",
    game,
  };
}

function legacyI7Snapshot(): Record<string, unknown> {
  const current = snapshot().game as Record<string, unknown>;
  const game = { ...current };
  const character = { ...(current.character as Record<string, unknown>) };
  delete character.name;
  delete character.calling;
  delete character.classRank;
  delete character.classStage;
  delete character.classXp;
  delete character.specialization;
  delete character.skills;
  game.character = character;
  game.advancementVersion = 2;
  delete game.portalActive;
  delete game.coins;
  delete game.flags;
  delete game.npcs;
  delete game.quests;
  delete game.dialogue;
  delete game.vendorOpen;
  delete game.vendorSales;

  return {
    schemaVersion: I7_SAVE_SCHEMA_VERSION,
    generatorVersion: 6,
    contentVersion: 6,
    savedAt: "2026-12-26T00:00:00.000Z",
    game,
  };
}

function legacyI8Snapshot(): Record<string, unknown> {
  const current = snapshot().game as Record<string, unknown>;
  const game = { ...current };
  delete game.portalActive;
  delete game.coins;
  delete game.flags;
  delete game.npcs;
  delete game.quests;
  delete game.dialogue;
  delete game.vendorOpen;
  delete game.vendorSales;
  game.advancementVersion = 3;

  return {
    schemaVersion: PREVIOUS_SAVE_SCHEMA_VERSION,
    generatorVersion: 6,
    contentVersion: 7,
    savedAt: "2026-12-26T00:00:00.000Z",
    game,
  };
}

function legacyI13Snapshot(): Record<string, unknown> {
  const current = snapshot().game as Record<string, unknown>;
  const game = { ...current };
  delete game.playLog;

  return {
    schemaVersion: I13_SAVE_SCHEMA_VERSION,
    generatorVersion: 11,
    contentVersion: 12,
    savedAt: "2026-12-26T00:00:00.000Z",
    game,
  };
}

function legacyI16Snapshot(): Record<string, unknown> {
  const current = snapshot().game as Record<string, unknown>;
  const game = { ...current };
  game.clock = { day: 1, turnInDay: 0 };

  return {
    schemaVersion: I16_SAVE_SCHEMA_VERSION,
    generatorVersion: 11,
    contentVersion: 12,
    savedAt: "2026-12-26T00:00:00.000Z",
    game,
  };
}

async function register(app: App, key = randomBytes(32).toString("base64url")): Promise<Client> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/players",
    payload: { key },
  });
  expect(response.statusCode).toBe(200);
  return {
    key,
    playerId: response.json<{ playerId: string }>().playerId,
    cookie: cookieFrom(response),
  };
}

async function recoverySession(app: App, key: string): Promise<Client> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/sessions",
    payload: { key },
  });
  expect(response.statusCode).toBe(200);
  return {
    key,
    playerId: response.json<{ playerId: string }>().playerId,
    cookie: cookieFrom(response),
  };
}

function auth(client: Client, idempotencyKey?: string): Record<string, string> {
  return {
    cookie: client.cookie,
    ...(idempotencyKey ? { [IDEMPOTENCY_HEADER]: idempotencyKey } : {}),
  };
}

async function createSlot(
  app: App,
  client: Client,
  options: { label?: string; snapshot?: SaveEnvelope; idem?: string } = {},
): Promise<SlotSummary> {
  const response = await app.inject({
    method: "POST",
    url: "/v1/games",
    headers: auth(client, options.idem ?? randomUUID()),
    payload: {
      label: options.label ?? "First run",
      snapshot: options.snapshot ?? snapshot(),
    },
  });
  expect(response.statusCode).toBe(201);
  return response.json<{ slot: SlotSummary }>().slot;
}

async function acquire(
  app: App,
  client: Client,
  slotId: string,
  clientInstanceId: string = randomUUID(),
  action = "acquire",
  fencingToken?: number,
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const response = await app.inject({
    method: "POST",
    url: `/v1/games/${slotId}/lease`,
    headers: auth(client, randomUUID()),
    payload: { action, clientInstanceId, ...(fencingToken ? { fencingToken } : {}) },
  });
  return { statusCode: response.statusCode, body: response.json<Record<string, unknown>>() };
}

async function save(
  app: App,
  client: Client,
  slotId: string,
  clientInstanceId: string,
  fencingToken: number,
  expectedRevision: number,
  options: { idem?: string; snapshot?: SaveEnvelope } = {},
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  const response = await app.inject({
    method: "PUT",
    url: `/v1/games/${slotId}`,
    headers: auth(client, options.idem ?? randomUUID()),
    payload: {
      expectedRevision,
      fencingToken,
      clientInstanceId,
      snapshot: options.snapshot ?? snapshot(0, expectedRevision),
    },
  });
  return { statusCode: response.statusCode, body: response.json<Record<string, unknown>>() };
}

describe("identity and authorization", () => {
  it("registers, hashes, recovers, and rejects unauthenticated slot access", async () => {
    const { app, dbPath } = testApp();
    const client = await register(app);

    const again = await register(app, client.key);
    expect(again.playerId).toBe(client.playerId);

    const list = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: { cookie: client.cookie },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toMatchObject({ slots: [], lease: null });

    const anonymous = await app.inject({ method: "GET", url: "/v1/games" });
    expect(anonymous.statusCode).toBe(401);

    const recovery = await recoverySession(app, client.key);
    expect(recovery.playerId).toBe(client.playerId);
    expect(recovery.cookie).not.toBe(client.cookie);

    const unknown = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: { key: randomBytes(32).toString("base64url") },
    });
    expect(unknown.statusCode).toBe(401);

    const invalidKey = await app.inject({
      method: "POST",
      url: "/v1/players",
      payload: { key: "short" },
    });
    expect(invalidKey.statusCode).toBe(400);

    const database = new DatabaseSync(dbPath);
    const playerRow = database
      .prepare("SELECT key_hash FROM players WHERE id = ?")
      .get(client.playerId) as { key_hash: string };
    const sessions = database
      .prepare("SELECT token_hash FROM sessions WHERE player_id = ?")
      .all(client.playerId) as Array<{ token_hash: string }>;
    database.close();

    expect(playerRow.key_hash).not.toBe(client.key);
    expect(playerRow.key_hash).toHaveLength(64);
    expect(sessions.every((row) => row.token_hash !== client.cookie.split("=")[1])).toBe(true);
  });

  it("isolates slots between players", async () => {
    const { app } = testApp();
    const owner = await register(app);
    const other = await register(app);
    const slot = await createSlot(app, owner);

    const otherList = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(other),
    });
    expect(otherList.json<{ slots: SlotSummary[] }>().slots).toHaveLength(0);

    const otherLoad = await app.inject({
      method: "GET",
      url: `/v1/games/${slot.id}`,
      headers: auth(other),
    });
    expect(otherLoad.statusCode).toBe(404);

    const otherDelete = await app.inject({
      method: "DELETE",
      url: `/v1/games/${slot.id}`,
      headers: auth(other, randomUUID()),
      payload: { expectedRevision: slot.revision, clientInstanceId: "other-client" },
    });
    expect(otherDelete.statusCode).toBe(404);
  });
});

describe("slots and quota", () => {
  it("derives act metadata for saved snapshots that predate the act field", async () => {
    const { app } = testApp();
    const client = await register(app);
    const legacy = snapshot();
    (legacy.game as Record<string, unknown>).quests = {
      accepted: {},
      completed: ["ring_in_the_yard", "first_crossing", "emberfall"],
      tracked: null,
    };
    const slot = await createSlot(app, client, { label: "Legacy act", snapshot: legacy });
    const list = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(client),
    });

    expect(list.statusCode).toBe(200);
    expect(
      list.json<{ slots: SlotSummary[] }>().slots.find((entry) => entry.id === slot.id)?.act,
    ).toBe(2);

    const actFour = snapshot();
    (actFour.game as Record<string, unknown>).quests = {
      accepted: {},
      completed: [
        "ring_in_the_yard",
        "first_crossing",
        "emberfall",
        "current_falters",
        "hold_the_line",
      ],
      tracked: null,
    };
    const fourth = await createSlot(app, client, { label: "Act 4", snapshot: actFour });
    const secondList = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(client),
    });

    expect(
      secondList.json<{ slots: SlotSummary[] }>().slots.find((entry) => entry.id === fourth.id)
        ?.act,
    ).toBe(4);
  });

  it("creates, lists, loads, idempotently creates, and validates snapshots", async () => {
    const { app } = testApp();
    const client = await register(app);
    const idem = randomUUID();
    const first = await createSlot(app, client, {
      label: "Millbrook run",
      idem,
    });
    const retried = await createSlot(app, client, {
      label: "Millbrook run",
      idem,
    });
    const second = await createSlot(app, client, {
      label: "Second run",
      snapshot: snapshot(0, 4),
    });

    expect(first.label).toBe("Millbrook run");
    expect(first.revision).toBe(1);
    expect(first.leased).toBe(false);
    expect(first.area).toBe("Millbrook");
    expect(retried.id).toBe(first.id);
    expect(second.id).not.toBe(first.id);

    const list = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(client),
    });
    expect(list.json<{ slots: SlotSummary[] }>().slots).toHaveLength(2);

    const loaded = await app.inject({
      method: "GET",
      url: `/v1/games/${first.id}`,
      headers: auth(client),
    });
    expect(loaded.statusCode).toBe(200);
    expect(loaded.json<{ snapshot: SaveEnvelope }>().snapshot.game).toEqual(snapshot().game);

    const missing = await app.inject({
      method: "GET",
      url: "/v1/games/missing",
      headers: auth(client),
    });
    expect(missing.statusCode).toBe(404);

    const noIdem = await app.inject({
      method: "POST",
      url: "/v1/games",
      headers: { cookie: client.cookie },
      payload: { label: "No key", snapshot: snapshot() },
    });
    expect(noIdem.statusCode).toBe(400);

    const badLabel = await app.inject({
      method: "POST",
      url: "/v1/games",
      headers: auth(client, randomUUID()),
      payload: { label: "", snapshot: snapshot() },
    });
    expect(badLabel.statusCode).toBe(400);

    const badVersion = await app.inject({
      method: "POST",
      url: "/v1/games",
      headers: auth(client, randomUUID()),
      payload: {
        label: "Bad version",
        snapshot: { ...snapshot(), generatorVersion: GENERATOR_VERSION + 1 },
      },
    });
    expect(badVersion.statusCode).toBe(400);

    const badShape = await app.inject({
      method: "POST",
      url: "/v1/games",
      headers: auth(client, randomUUID()),
      payload: { label: "Bad shape", snapshot: { ...snapshot(), game: {} } },
    });
    expect(badShape.statusCode).toBe(400);

    const noBody = await app.inject({
      method: "POST",
      url: "/v1/games",
      headers: auth(client, randomUUID()),
    });
    expect(noBody.statusCode).toBe(400);
  });

  it("enforces snapshot, slot, and total-byte quotas and frees space on delete", async () => {
    const first = snapshot();
    const firstBytes = Buffer.byteLength(JSON.stringify(first), "utf8");
    const { app } = testApp({
      maxSlots: 2,
      maxSnapshotBytes: 20_000,
      maxTotalBytes: firstBytes * 2 + 20,
    });
    const client = await register(app);
    const slot = await createSlot(app, client, { snapshot: first });

    const tooLarge = await app.inject({
      method: "POST",
      url: "/v1/games",
      headers: auth(client, randomUUID()),
      payload: { label: "Too large", snapshot: snapshot(30_000) },
    });
    expect(tooLarge.statusCode).toBe(413);

    await createSlot(app, client, { label: "Second", snapshot: first });
    const tooMany = await app.inject({
      method: "POST",
      url: "/v1/games",
      headers: auth(client, randomUUID()),
      payload: { label: "Third", snapshot: first },
    });
    expect(tooMany.statusCode).toBe(429);

    const deleted = await app.inject({
      method: "DELETE",
      url: `/v1/games/${slot.id}`,
      headers: auth(client, randomUUID()),
      payload: { expectedRevision: slot.revision, clientInstanceId: randomUUID() },
    });
    expect(deleted.statusCode).toBe(200);

    const replacement = await createSlot(app, client, { label: "Replacement", snapshot: first });
    expect(replacement.id).not.toBe(slot.id);

    const byteLimited = testApp({
      maxSlots: 8,
      maxSnapshotBytes: 20_000,
      maxTotalBytes: firstBytes + 20,
    });
    const limitedClient = await register(byteLimited.app);
    const limitedSlot = await createSlot(byteLimited.app, limitedClient, { snapshot: first });
    const noSpace = await byteLimited.app.inject({
      method: "POST",
      url: "/v1/games",
      headers: auth(limitedClient, randomUUID()),
      payload: { label: "Over quota", snapshot: first },
    });
    expect(noSpace.statusCode).toBe(429);

    const freed = await byteLimited.app.inject({
      method: "DELETE",
      url: `/v1/games/${limitedSlot.id}`,
      headers: auth(limitedClient, randomUUID()),
      payload: { expectedRevision: limitedSlot.revision, clientInstanceId: randomUUID() },
    });
    expect(freed.statusCode).toBe(200);
    await createSlot(byteLimited.app, limitedClient, { label: "Replacement", snapshot: first });
  });

  it("requires a valid play log on current create and save requests", async () => {
    const { app } = testApp();
    const client = await register(app);
    const missing = snapshot();
    delete (missing.game as Record<string, unknown>).playLog;
    const malformed = snapshot();
    (malformed.game as Record<string, unknown>).playLog = [{ turn: 0 }];
    const slot = await createSlot(app, client);
    const instance = randomUUID();
    const lease = await acquire(app, client, slot.id, instance);
    const token = (lease.body.lease as { fencingToken: number }).fencingToken;

    for (const candidate of [missing, malformed]) {
      const response = await app.inject({
        method: "POST",
        url: "/v1/games",
        headers: auth(client, randomUUID()),
        payload: { label: "Bad play log", snapshot: candidate },
      });
      expect(response.statusCode).toBe(400);
      expect(response.json<{ code: string }>().code).toBe("invalid_snapshot");

      const saved = await save(app, client, slot.id, instance, token, 1, { snapshot: candidate });
      expect(saved.statusCode).toBe(400);
      expect(saved.body.code).toBe("invalid_snapshot");
    }
  });

  it("stores and returns play log entries in snapshots", async () => {
    const { app } = testApp();
    const client = await register(app);
    const created = snapshot();
    (created.game as Record<string, unknown>).playLog = [
      { turn: 1, message: "Move north" },
      { turn: 2, message: "Attack Cave rat (east)" },
    ];
    const slot = await createSlot(app, client, { snapshot: created });

    const loaded = await app.inject({
      method: "GET",
      url: `/v1/games/${slot.id}`,
      headers: auth(client),
    });
    expect(loaded.statusCode).toBe(200);
    expect(loaded.json<{ snapshot: SaveEnvelope }>().snapshot.game).toEqual(created.game);

    const instance = randomUUID();
    const lease = await acquire(app, client, slot.id, instance);
    const token = (lease.body.lease as { fencingToken: number }).fencingToken;
    const updated = snapshot();
    (updated.game as Record<string, unknown>).playLog = [{ turn: 3, message: "Wait" }];
    const saved = await save(app, client, slot.id, instance, token, 1, { snapshot: updated });
    expect(saved.statusCode).toBe(200);

    const reloaded = await app.inject({
      method: "GET",
      url: `/v1/games/${slot.id}`,
      headers: auth(client),
    });
    expect(reloaded.statusCode).toBe(200);
    expect(
      (reloaded.json<{ snapshot: SaveEnvelope }>().snapshot.game as { playLog: unknown }).playLog,
    ).toEqual([{ turn: 3, message: "Wait" }]);
  });

  it("rejects oversized request bodies at the transport boundary", async () => {
    const { app } = testApp({ maxSnapshotBytes: 1000 });
    const client = await register(app);
    const response = await app.inject({
      method: "POST",
      url: "/v1/games",
      headers: auth(client, randomUUID()),
      payload: { label: "Huge", snapshot: snapshot(200_000) },
    });
    expect(response.statusCode).toBe(413);
  });
});

describe("leases and fencing", () => {
  it("allows one lease per player, supports takeover, and fences the old client", async () => {
    const { app } = testApp();
    const owner = await register(app);
    const slot = await createSlot(app, owner);
    const firstClient = randomUUID();
    const secondClient = randomUUID();
    const firstLease = await acquire(app, owner, slot.id, firstClient);
    expect(firstLease.statusCode).toBe(200);
    const token = (firstLease.body.lease as { fencingToken: number }).fencingToken;
    expect(token).toBe(1);

    const secondTab = await acquire(app, owner, slot.id, secondClient);
    expect(secondTab.statusCode).toBe(409);

    const secondBrowser = await recoverySession(app, owner.key);
    const browserLease = await acquire(app, secondBrowser, slot.id, secondClient);
    expect(browserLease.statusCode).toBe(409);

    const takeover = await acquire(app, secondBrowser, slot.id, secondClient, "takeover");
    expect(takeover.statusCode).toBe(200);
    const takeoverToken = (takeover.body.lease as { fencingToken: number }).fencingToken;
    expect(takeoverToken).toBeGreaterThan(token);

    const staleSave = await save(app, owner, slot.id, firstClient, token, 1);
    expect(staleSave.statusCode).toBe(412);
    const staleHeartbeat = await acquire(app, owner, slot.id, firstClient, "heartbeat", token);
    expect(staleHeartbeat.statusCode).toBe(412);

    const currentSave = await save(app, secondBrowser, slot.id, secondClient, takeoverToken, 1);
    expect(currentSave.statusCode).toBe(200);

    const sameOwner = await acquire(app, secondBrowser, slot.id, secondClient);
    expect(sameOwner.statusCode).toBe(200);
    expect((sameOwner.body.lease as { fencingToken: number }).fencingToken).toBe(takeoverToken);

    const released = await acquire(
      app,
      secondBrowser,
      slot.id,
      secondClient,
      "release",
      takeoverToken,
    );
    expect(released.statusCode).toBe(200);
    expect(released.body.lease).toBeNull();

    const nextLease = await acquire(app, secondBrowser, slot.id, secondClient);
    expect(nextLease.statusCode).toBe(200);
    expect((nextLease.body.lease as { fencingToken: number }).fencingToken).toBe(takeoverToken + 1);
  });

  it("prevents leasing a second slot and expires idle leases", async () => {
    let now = 1_000_000;
    const { app } = testApp({ leaseTtlMs: 1000, now: () => now });
    const client = await register(app);
    const first = await createSlot(app, client, { label: "First" });
    const second = await createSlot(app, client, { label: "Second" });
    const instance = randomUUID();
    const firstLease = await acquire(app, client, first.id, instance);
    const token = (firstLease.body.lease as { fencingToken: number }).fencingToken;

    const otherSlot = await acquire(app, client, second.id, instance);
    expect(otherSlot.statusCode).toBe(409);

    now += 1001;
    const expiredSave = await save(app, client, first.id, instance, token, 1);
    expect(expiredSave.statusCode).toBe(412);

    const revived = await acquire(app, client, first.id, instance);
    expect(revived.statusCode).toBe(200);
    expect((revived.body.lease as { fencingToken: number }).fencingToken).toBe(token + 1);

    const release = await acquire(app, client, first.id, instance, "release", token + 1);
    expect(release.statusCode).toBe(200);
    const switchTarget = await app.inject({
      method: "POST",
      url: `/v1/games/${second.id}/switch`,
      headers: auth(client, randomUUID()),
      payload: { fromSlotId: null, clientInstanceId: instance },
    });
    expect(switchTarget.statusCode).toBe(200);
  });
});

describe("saves and idempotency", () => {
  it("rejects stale revisions and lost leases, then retries idempotently", async () => {
    const { app } = testApp();
    const client = await register(app);
    const slot = await createSlot(app, client);
    const instance = randomUUID();
    const lease = await acquire(app, client, slot.id, instance);
    const token = (lease.body.lease as { fencingToken: number }).fencingToken;

    const saved = await save(app, client, slot.id, instance, token, 1);
    expect(saved.statusCode).toBe(200);
    expect((saved.body.slot as SlotSummary).revision).toBe(2);

    const stale = await save(app, client, slot.id, instance, token, 1);
    expect(stale.statusCode).toBe(409);

    const wrongToken = await save(app, client, slot.id, instance, token + 1, 2);
    expect(wrongToken.statusCode).toBe(412);

    const noLease = await recoverySession(app, client.key);
    const unleased = await save(app, noLease, slot.id, instance, token, 2);
    expect(unleased.statusCode).toBe(412);

    const idem = randomUUID();
    const first = await save(app, client, slot.id, instance, token, 2, {
      idem,
      snapshot: snapshot(0, 3),
    });
    expect(first.statusCode).toBe(200);
    const repeated = await save(app, client, slot.id, instance, token, 2, {
      idem,
      snapshot: snapshot(0, 3),
    });
    expect(repeated.statusCode).toBe(200);
    expect(repeated.body).toEqual(first.body);

    const newKey = await save(app, client, slot.id, instance, token, 2);
    expect(newKey.statusCode).toBe(409);
  });

  it("rejects a save with an invalid snapshot and records version metadata", async () => {
    const { app } = testApp();
    const client = await register(app);
    const slot = await createSlot(app, client);
    const instance = randomUUID();
    const lease = await acquire(app, client, slot.id, instance);
    const token = (lease.body.lease as { fencingToken: number }).fencingToken;

    const invalid = await app.inject({
      method: "PUT",
      url: `/v1/games/${slot.id}`,
      headers: auth(client, randomUUID()),
      payload: {
        expectedRevision: 1,
        fencingToken: token,
        clientInstanceId: instance,
        snapshot: { ...snapshot(), schemaVersion: SAVE_SCHEMA_VERSION + 1 },
      },
    });
    expect(invalid.statusCode).toBe(400);

    const missing = await app.inject({
      method: "PUT",
      url: `/v1/games/${slot.id}`,
      headers: auth(client, randomUUID()),
      payload: { expectedRevision: 1, fencingToken: token, clientInstanceId: instance },
    });
    expect(missing.statusCode).toBe(400);
  });
});

describe("delete and atomic switch", () => {
  it("requires lease and revision for an abandon, then deletes only that slot", async () => {
    const { app } = testApp();
    const client = await register(app);
    const first = await createSlot(app, client, { label: "First" });
    const second = await createSlot(app, client, { label: "Second" });
    const instance = randomUUID();
    const lease = await acquire(app, client, first.id, instance);
    const token = (lease.body.lease as { fencingToken: number }).fencingToken;

    const withoutLease = await app.inject({
      method: "DELETE",
      url: `/v1/games/${first.id}`,
      headers: auth(client, randomUUID()),
      payload: { expectedRevision: 1, clientInstanceId: instance },
    });
    expect(withoutLease.statusCode).toBe(412);

    const stale = await app.inject({
      method: "DELETE",
      url: `/v1/games/${first.id}`,
      headers: auth(client, randomUUID()),
      payload: {
        expectedRevision: 2,
        clientInstanceId: instance,
        fencingToken: token,
      },
    });
    expect(stale.statusCode).toBe(409);

    const wrongToken = await app.inject({
      method: "DELETE",
      url: `/v1/games/${first.id}`,
      headers: auth(client, randomUUID()),
      payload: {
        expectedRevision: 1,
        clientInstanceId: instance,
        fencingToken: token + 1,
      },
    });
    expect(wrongToken.statusCode).toBe(412);

    const deleted = await app.inject({
      method: "DELETE",
      url: `/v1/games/${first.id}`,
      headers: auth(client, randomUUID()),
      payload: {
        expectedRevision: 1,
        clientInstanceId: instance,
        fencingToken: token,
      },
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toEqual({ deleted: true, slotId: first.id });

    const list = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(client),
    });
    expect(list.json<{ slots: SlotSummary[] }>().slots.map((item) => item.id)).toEqual([second.id]);

    const secondDelete = await app.inject({
      method: "DELETE",
      url: `/v1/games/${second.id}`,
      headers: auth(client, randomUUID()),
      payload: { expectedRevision: 1, clientInstanceId: instance },
    });
    expect(secondDelete.statusCode).toBe(200);
  });

  it("switches atomically and rolls back a failed save", async () => {
    const { app } = testApp();
    const client = await register(app);
    const first = await createSlot(app, client, { label: "First" });
    const second = await createSlot(app, client, { label: "Second" });
    const instance = randomUUID();
    const lease = await acquire(app, client, first.id, instance);
    const token = (lease.body.lease as { fencingToken: number }).fencingToken;

    const failed = await app.inject({
      method: "POST",
      url: `/v1/games/${second.id}/switch`,
      headers: auth(client, randomUUID()),
      payload: {
        fromSlotId: first.id,
        expectedRevision: 99,
        fencingToken: token,
        clientInstanceId: instance,
        snapshot: snapshot(0, 1),
      },
    });
    expect(failed.statusCode).toBe(409);

    const stillFirst = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(client),
    });
    expect(stillFirst.json<{ lease: { slotId: string } }>().lease.slotId).toBe(first.id);
    const unchanged = await app.inject({
      method: "GET",
      url: `/v1/games/${first.id}`,
      headers: auth(client),
    });
    expect(unchanged.json<{ slot: SlotSummary }>().slot.revision).toBe(1);

    const switched = await app.inject({
      method: "POST",
      url: `/v1/games/${second.id}/switch`,
      headers: auth(client, randomUUID()),
      payload: {
        fromSlotId: first.id,
        expectedRevision: 1,
        fencingToken: token,
        clientInstanceId: instance,
        snapshot: snapshot(0, 1),
      },
    });
    expect(switched.statusCode).toBe(200);
    const body = switched.json<{
      savedSlot: SlotSummary;
      targetSlot: SlotSummary;
      lease: { slotId: string; fencingToken: number };
    }>();
    expect(body.savedSlot.revision).toBe(2);
    expect(body.lease.slotId).toBe(second.id);
    expect(body.lease.fencingToken).toBe(token + 1);

    const oldSave = await save(app, client, first.id, instance, token + 1, 2);
    expect(oldSave.statusCode).toBe(412);

    const targetLease = await acquire(app, client, second.id, instance);
    expect(targetLease.statusCode).toBe(200);
    expect((targetLease.body.lease as { fencingToken: number }).fencingToken).toBe(token + 1);
  });

  it("switches from no current slot only when no lease is active", async () => {
    const { app } = testApp();
    const client = await register(app);
    const first = await createSlot(app, client, { label: "First" });
    const second = await createSlot(app, client, { label: "Second" });
    const instance = randomUUID();

    const acquireSecond = await app.inject({
      method: "POST",
      url: `/v1/games/${second.id}/switch`,
      headers: auth(client, randomUUID()),
      payload: { fromSlotId: null, clientInstanceId: instance },
    });
    expect(acquireSecond.statusCode).toBe(200);

    const activeConflict = await app.inject({
      method: "POST",
      url: `/v1/games/${first.id}/switch`,
      headers: auth(client, randomUUID()),
      payload: { fromSlotId: null, clientInstanceId: instance },
    });
    expect(activeConflict.statusCode).toBe(409);

    const sameSlot = await app.inject({
      method: "POST",
      url: `/v1/games/${first.id}/switch`,
      headers: auth(client, randomUUID()),
      payload: {
        fromSlotId: first.id,
        expectedRevision: 1,
        fencingToken: 1,
        clientInstanceId: instance,
        snapshot: snapshot(),
      },
    });
    expect(sameSlot.statusCode).toBe(409);

    const missingTarget = await app.inject({
      method: "POST",
      url: "/v1/games/missing/switch",
      headers: auth(client, randomUUID()),
      payload: { fromSlotId: null, clientInstanceId: instance },
    });
    expect(missingTarget.statusCode).toBe(404);
  });
});

describe("player deletion", () => {
  it("deletes the authenticated player, cascades every dependent row, and clears the cookie", async () => {
    const { app, dbPath } = testApp();
    const client = await register(app);
    const recovery = await recoverySession(app, client.key);
    const other = await register(app);
    const slot = await createSlot(app, client, { label: "Doomed" });
    const otherSlot = await createSlot(app, other, { label: "Kept" });
    const instance = randomUUID();
    const lease = await acquire(app, client, slot.id, instance);
    const token = (lease.body.lease as { fencingToken: number }).fencingToken;
    expect((await save(app, client, slot.id, instance, token, 1)).statusCode).toBe(200);

    const deleted = await app.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: { cookie: client.cookie, origin: "http://localhost" },
    });

    expect(deleted.statusCode).toBe(200);
    expect(deleted.json<DeletePlayerResponse>()).toEqual({
      deleted: true,
      playerId: client.playerId,
    });
    const setCookie = deleted.headers["set-cookie"];
    const cookieHeader = Array.isArray(setCookie) ? setCookie[0] : setCookie;
    expect(cookieHeader).toContain("rogueish_session=;");
    expect(cookieHeader).toContain("Max-Age=0");

    const database = new DatabaseSync(dbPath);
    const ownedRows = (table: string, column: string): number =>
      (
        database
          .prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE ${column} = ?`)
          .get(client.playerId) as { count: number }
      ).count;

    expect(ownedRows("players", "id")).toBe(0);
    expect(ownedRows("sessions", "player_id")).toBe(0);
    expect(ownedRows("slots", "player_id")).toBe(0);
    expect(ownedRows("leases", "player_id")).toBe(0);
    expect(ownedRows("idempotency", "player_id")).toBe(0);
    const otherSlots = database
      .prepare("SELECT id FROM slots WHERE player_id = ?")
      .all(other.playerId) as Array<{ id: string }>;
    const otherSessions = database
      .prepare("SELECT token_hash FROM sessions WHERE player_id = ?")
      .all(other.playerId) as Array<{ token_hash: string }>;
    database.close();
    expect(otherSlots.map((row) => row.id)).toEqual([otherSlot.id]);
    expect(otherSessions).toHaveLength(1);

    const stale = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(client),
    });
    expect(stale.statusCode).toBe(401);
    const recoveredStale = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(recovery),
    });
    expect(recoveredStale.statusCode).toBe(401);
    const intact = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(other),
    });
    expect(intact.json<{ slots: SlotSummary[] }>().slots.map((item) => item.id)).toEqual([
      otherSlot.id,
    ]);
  });

  it("rejects a stale session after deletion and lets the old key register a fresh player", async () => {
    const { app } = testApp();
    const key = randomBytes(32).toString("base64url");
    const client = await register(app, key);
    const oldSlot = await createSlot(app, client, { label: "Old" });
    const idempotency = randomUUID();

    const deleted = await app.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: auth(client, idempotency),
    });
    expect(deleted.statusCode).toBe(200);

    const recovery = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: { key },
    });
    expect(recovery.statusCode).toBe(401);

    const fresh = await register(app, key);
    expect(fresh.playerId).not.toBe(client.playerId);
    expect(fresh.cookie).not.toBe(client.cookie);

    const freshList = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(fresh),
    });
    expect(freshList.json<{ slots: SlotSummary[] }>().slots).toHaveLength(0);

    const staleRetry = await app.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: auth(client, idempotency),
    });
    expect(staleRetry.statusCode).toBe(401);
    expect(staleRetry.json()).toMatchObject({ code: "unauthenticated" });

    const freshSlot = await createSlot(app, fresh, { label: "Fresh" });
    const oldLoad = await app.inject({
      method: "GET",
      url: `/v1/games/${oldSlot.id}`,
      headers: auth(fresh),
    });
    expect(oldLoad.statusCode).toBe(404);

    const staleWithoutReplay = await app.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: auth(client, randomUUID()),
    });
    expect(staleWithoutReplay.statusCode).toBe(401);

    const survived = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(fresh),
    });
    expect(survived.json<{ slots: SlotSummary[] }>().slots.map((item) => item.id)).toEqual([
      freshSlot.id,
    ]);
  });

  it("requires a session and a trusted origin, leaving the data intact when refused", async () => {
    const { app } = testApp();
    const client = await register(app);
    const slot = await createSlot(app, client);

    const anonymous = await app.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: { origin: "http://localhost" },
    });
    expect(anonymous.statusCode).toBe(401);

    const foreign = await app.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: { ...auth(client, randomUUID()), origin: "https://evil.example" },
    });
    expect(foreign.statusCode).toBe(403);
    expect(foreign.json()).toMatchObject({ code: "invalid_origin" });

    const malformed = await app.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: { ...auth(client, randomUUID()), origin: "not a url" },
    });
    expect(malformed.statusCode).toBe(403);

    const wrongScheme = await app.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: { ...auth(client, randomUUID()), origin: "file:///tmp/player" },
    });
    expect(wrongScheme.statusCode).toBe(403);

    const badJson = await app.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: {
        ...auth(client, randomUUID()),
        origin: "http://localhost",
        "content-type": "application/json",
      },
      payload: "{not json",
    });
    expect(badJson.statusCode).toBe(400);

    const intact = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(client),
    });
    expect(intact.statusCode).toBe(200);
    expect(intact.json<{ slots: SlotSummary[] }>().slots.map((item) => item.id)).toEqual([slot.id]);

    const deleted = await app.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: {
        ...auth(client, randomUUID()),
        host: "127.0.0.1:3100",
        origin: "http://localhost:5173",
        "content-type": "application/json",
      },
    });
    expect(deleted.statusCode).toBe(200);
  });

  it("deletes only the authenticated player even when another player id is supplied", async () => {
    const { app } = testApp();
    const attacker = await register(app);
    const victim = await register(app);
    const victimSlot = await createSlot(app, victim);

    const deleted = await app.inject({
      method: "DELETE",
      url: `/v1/player?playerId=${victim.playerId}`,
      headers: auth(attacker, randomUUID()),
      payload: { playerId: victim.playerId },
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json<DeletePlayerResponse>().playerId).toBe(attacker.playerId);

    const attackerList = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(attacker),
    });
    expect(attackerList.statusCode).toBe(401);

    const victimList = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(victim),
    });
    expect(victimList.statusCode).toBe(200);
    expect(victimList.json<{ slots: SlotSummary[] }>().slots.map((item) => item.id)).toEqual([
      victimSlot.id,
    ]);
  });
});

describe("storage and restart", () => {
  it("survives a server restart and can recover via the player key", async () => {
    const dbPath = tempDatabase();
    let app = buildApp({ dbPath });
    cleanups.push(() => app.close());
    const client = await register(app);
    const slot = await createSlot(app, client);
    const instance = randomUUID();
    const lease = await acquire(app, client, slot.id, instance);
    const token = (lease.body.lease as { fencingToken: number }).fencingToken;
    const saved = await save(app, client, slot.id, instance, token, 1);
    expect(saved.statusCode).toBe(200);
    await app.close();

    const database = new DatabaseSync(dbPath);
    const migrations = database
      .prepare("SELECT version FROM schema_migrations ORDER BY version")
      .all() as Array<{ version: number }>;
    database.close();
    expect(migrations).toEqual([{ version: 1 }]);

    app = buildApp({ dbPath });
    const afterRestart = await app.inject({
      method: "GET",
      url: `/v1/games/${slot.id}`,
      headers: auth(client),
    });
    expect(afterRestart.statusCode).toBe(200);
    expect(afterRestart.json<{ slot: SlotSummary }>().slot.revision).toBe(2);

    const recovered = await recoverySession(app, client.key);
    const recoveredList = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: auth(recovered),
    });
    expect(recoveredList.json<{ slots: SlotSummary[] }>().slots).toHaveLength(1);
    await app.close();
  });

  it("reports unknown players and invalid lease actions", async () => {
    const { app } = testApp();
    const client = await register(app);
    const slot = await createSlot(app, client);

    const badAction = await app.inject({
      method: "POST",
      url: `/v1/games/${slot.id}/lease`,
      headers: auth(client, randomUUID()),
      payload: { action: "bogus", clientInstanceId: "instance-id" },
    });
    expect(badAction.statusCode).toBe(400);

    const missingHeartbeat = await acquire(app, client, slot.id, "instance-id", "heartbeat", 1);
    expect(missingHeartbeat.statusCode).toBe(412);

    const missingClient = await app.inject({
      method: "POST",
      url: `/v1/games/${slot.id}/lease`,
      headers: auth(client, randomUUID()),
      payload: { action: "acquire" },
    });
    expect(missingClient.statusCode).toBe(400);
  });

  it("accepts an I5 snapshot on load so the client can migrate it", async () => {
    const { app, dbPath } = testApp();
    const client = await register(app);
    const slot = await createSlot(app, client);
    const database = new DatabaseSync(dbPath);
    database
      .prepare("UPDATE slots SET snapshot = ? WHERE id = ?")
      .run(JSON.stringify(legacyV2Snapshot()), slot.id);
    database.close();

    const response = await app.inject({
      method: "GET",
      url: `/v1/games/${slot.id}`,
      headers: auth(client),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<{ snapshot: { schemaVersion: number } }>().snapshot.schemaVersion).toBe(
      I5_SAVE_SCHEMA_VERSION,
    );
  });

  it("accepts an I6 snapshot on load so the client can migrate it", async () => {
    const { app, dbPath } = testApp();
    const client = await register(app);
    const slot = await createSlot(app, client);
    const database = new DatabaseSync(dbPath);
    database
      .prepare("UPDATE slots SET snapshot = ? WHERE id = ?")
      .run(JSON.stringify(legacyI6Snapshot()), slot.id);
    database.close();

    const response = await app.inject({
      method: "GET",
      url: `/v1/games/${slot.id}`,
      headers: auth(client),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<{ snapshot: { schemaVersion: number } }>().snapshot.schemaVersion).toBe(
      I6_SAVE_SCHEMA_VERSION,
    );
  });

  it("accepts an I7 snapshot on load so the client can migrate it", async () => {
    const { app, dbPath } = testApp();
    const client = await register(app);
    const slot = await createSlot(app, client);
    const database = new DatabaseSync(dbPath);
    database
      .prepare("UPDATE slots SET snapshot = ? WHERE id = ?")
      .run(JSON.stringify(legacyI7Snapshot()), slot.id);
    database.close();

    const response = await app.inject({
      method: "GET",
      url: `/v1/games/${slot.id}`,
      headers: auth(client),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<{ snapshot: { schemaVersion: number } }>().snapshot.schemaVersion).toBe(
      I7_SAVE_SCHEMA_VERSION,
    );
  });

  it("accepts an I8 snapshot on load so the client can migrate it", async () => {
    const { app, dbPath } = testApp();
    const client = await register(app);
    const slot = await createSlot(app, client);
    const database = new DatabaseSync(dbPath);
    database
      .prepare("UPDATE slots SET snapshot = ? WHERE id = ?")
      .run(JSON.stringify(legacyI8Snapshot()), slot.id);
    database.close();

    const response = await app.inject({
      method: "GET",
      url: `/v1/games/${slot.id}`,
      headers: auth(client),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<{ snapshot: { schemaVersion: number } }>().snapshot.schemaVersion).toBe(
      PREVIOUS_SAVE_SCHEMA_VERSION,
    );
  });
  it("accepts an I13 snapshot on load so the client can migrate it", async () => {
    const { app, dbPath } = testApp();
    const client = await register(app);
    const slot = await createSlot(app, client);
    const database = new DatabaseSync(dbPath);
    database
      .prepare("UPDATE slots SET snapshot = ? WHERE id = ?")
      .run(JSON.stringify(legacyI13Snapshot()), slot.id);
    database.close();

    const response = await app.inject({
      method: "GET",
      url: `/v1/games/${slot.id}`,
      headers: auth(client),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<{ snapshot: { schemaVersion: number } }>().snapshot.schemaVersion).toBe(
      I13_SAVE_SCHEMA_VERSION,
    );
  });
  it("accepts an I16 snapshot on load so the client can migrate it", async () => {
    const { app, dbPath } = testApp();
    const client = await register(app);
    const slot = await createSlot(app, client);
    const database = new DatabaseSync(dbPath);
    database
      .prepare("UPDATE slots SET snapshot = ? WHERE id = ?")
      .run(JSON.stringify(legacyI16Snapshot()), slot.id);
    database.close();

    const response = await app.inject({
      method: "GET",
      url: `/v1/games/${slot.id}`,
      headers: auth(client),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<{ snapshot: { schemaVersion: number } }>().snapshot.schemaVersion).toBe(
      I16_SAVE_SCHEMA_VERSION,
    );
  });
});
