import Fastify from "fastify";
import type { FastifyHttpsOptions, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Server as HttpsServer } from "node:https";
import {
  APP_NAME,
  APP_VERSION,
  DEFAULT_LEASE_TTL_MS,
  DEFAULT_MAX_SLOTS,
  DEFAULT_MAX_SNAPSHOT_BYTES,
  DEFAULT_MAX_TOTAL_BYTES,
  IDEMPOTENCY_HEADER,
  validateSaveEnvelope,
} from "@rogueish/shared";
import type {
  ApiError,
  CreateGameRequest,
  CreateGameResponse,
  DeleteGameRequest,
  DeleteGameResponse,
  DeletePlayerResponse,
  HealthResponse,
  LeaseAction,
  LeaseInfo,
  LeaseRequest,
  LeaseResponse,
  ListGamesResponse,
  LoadGameResponse,
  PlayerRequest,
  PlayerResponse,
  SaveEnvelope,
  SaveGameRequest,
  SaveGameResponse,
  SlotSummary,
  SwitchGameRequest,
  SwitchGameResponse,
} from "@rogueish/shared";
import { SaveStore } from "./db/store.js";
import type { SessionRecord } from "./db/store.js";
import { StaticSite, installStaticSite } from "./static.js";
import {
  FixedWindowRateLimiter,
  HSTS_HEADER_VALUE,
  isTrustedOrigin,
  resolveSecurityOptions,
} from "./security.js";
import type { SecurityOptions } from "./security.js";

const SESSION_COOKIE = "rogueish_session";
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const IDENTITY_PATHS = new Set(["/v1/players", "/v1/sessions"]);
const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
};

export interface BuildAppOptions extends SecurityOptions {
  dbPath?: string;
  staticDir?: string;
  https?: NonNullable<FastifyHttpsOptions<HttpsServer>["https"]>;
  maxSlots?: number;
  maxSnapshotBytes?: number;
  maxTotalBytes?: number;
  leaseTtlMs?: number;
  now?: () => number;
}

class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly headers: Readonly<Record<string, string>>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    headers: Readonly<Record<string, string>> = {},
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.headers = headers;
  }
}

interface MutationResult {
  statusCode: number;
  body: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readCookie(header: string | undefined, name: string): string | null {
  if (!header) {
    return null;
  }

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");

    if (separator < 0) {
      continue;
    }

    const cookieName = part.slice(0, separator).trim();

    if (cookieName === name) {
      try {
        return decodeURIComponent(part.slice(separator + 1).trim());
      } catch {
        return null;
      }
    }
  }

  return null;
}

function setSessionCookie(reply: FastifyReply, token: string, secure: boolean): void {
  reply.header(
    "set-cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}${secure ? "; Secure" : ""}`,
  );
}

function clearSessionCookie(reply: FastifyReply, secure: boolean): void {
  reply.header(
    "set-cookie",
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure ? "; Secure" : ""}`,
  );
}

function apiPath(url: string): string {
  const queryIndex = url.indexOf("?");
  const pathname = queryIndex === -1 ? url : url.slice(0, queryIndex);

  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

function isApiPath(path: string): boolean {
  return path === "/v1" || path.startsWith("/v1/");
}

function saveRateLimitKey(store: SaveStore, request: FastifyRequest): string {
  const token = readCookie(request.headers.cookie, SESSION_COOKIE);

  if (token) {
    const session = store.sessionForToken(token);

    if (session) {
      return `player:${session.playerId}`;
    }
  }

  return `ip:${request.ip}`;
}

function bodyRecord(request: FastifyRequest): Record<string, unknown> {
  if (!isRecord(request.body)) {
    throw new HttpError(400, "invalid_request", "Request body must be a JSON object.");
  }

  return request.body;
}

function playerKey(value: unknown): string {
  if (typeof value !== "string" || value.length < 32 || value.length > 512) {
    throw new HttpError(400, "invalid_key", "Player key must be a high-entropy string.");
  }

  return value;
}

function labelValue(value: unknown): string {
  if (typeof value !== "string") {
    throw new HttpError(400, "invalid_label", "Slot label must be a string.");
  }

  const label = value.trim();

  if (label.length < 1 || label.length > 80) {
    throw new HttpError(400, "invalid_label", "Slot label must be 1-80 characters.");
  }

  return label;
}

function clientInstance(value: unknown): string {
  if (typeof value !== "string" || value.length < 8 || value.length > 200) {
    throw new HttpError(400, "invalid_client", "Client instance id is missing or invalid.");
  }

  return value;
}

function integerValue(value: unknown, name: string, minimum = 0): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < minimum) {
    throw new HttpError(400, "invalid_request", `${name} must be an integer.`);
  }

  return value;
}

function snapshotValue(value: unknown): { snapshot: SaveEnvelope; text: string; bytes: number } {
  const validation = validateSaveEnvelope(value);

  if (!validation.ok) {
    throw new HttpError(400, "invalid_snapshot", validation.error);
  }

  const text = JSON.stringify(validation.save);
  return { snapshot: validation.save, text, bytes: Buffer.byteLength(text, "utf8") };
}

function snapshotMeta(snapshot: SaveEnvelope): { seed: number; turn: number; area: string } {
  const game = snapshot.game as Record<string, unknown>;
  const areas = game.areas as Record<string, { map?: { name?: unknown } }>;
  const current = areas[game.currentArea as string];

  return {
    seed: game.seed as number,
    turn: game.turns as number,
    area: typeof current?.map?.name === "string" ? current.map.name : "Unknown",
  };
}

function idempotencyKey(request: FastifyRequest): string {
  const value = request.headers[IDEMPOTENCY_HEADER];
  const key = Array.isArray(value) ? value[0] : value;

  if (typeof key !== "string" || key.length < 1 || key.length > 200) {
    throw new HttpError(
      400,
      "idempotency_key_required",
      "Every mutating slot request needs an Idempotency-Key header.",
    );
  }

  return key;
}

function requireSession(store: SaveStore, request: FastifyRequest): SessionRecord {
  const token = readCookie(request.headers.cookie, SESSION_COOKIE);

  if (!token) {
    throw new HttpError(401, "unauthenticated", "A session is required.");
  }

  const session = store.sessionForToken(token);

  if (!session) {
    throw new HttpError(401, "unauthenticated", "The session has expired or is invalid.");
  }

  return session;
}

function leaseValue(store: SaveStore, playerId: string): LeaseInfo | null {
  return store.leaseInfo(playerId);
}

export function buildApp(options: BuildAppOptions = {}) {
  const security = resolveSecurityOptions(options);
  const now = options.now ?? (() => Date.now());
  const maxSlotBytes = options.maxSnapshotBytes ?? DEFAULT_MAX_SNAPSHOT_BYTES;
  const staticSite = options.staticDir ? new StaticSite(options.staticDir) : null;
  const store = new SaveStore({
    path: options.dbPath ?? "data/rogueish.sqlite",
    maxSlots: options.maxSlots ?? DEFAULT_MAX_SLOTS,
    maxSnapshotBytes: maxSlotBytes,
    maxTotalBytes: options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES,
    leaseTtlMs: options.leaseTtlMs ?? DEFAULT_LEASE_TTL_MS,
    now,
  });
  const serverOptions = {
    logger: false as const,
    bodyLimit: maxSlotBytes + 128_000,
    trustProxy: security.trustProxy,
  };
  // Fastify's factory returns a different instance type for HTTP and HTTPS while the routes
  // below are identical, so keep one instance type for the rest of the builder.
  const app = (options.https
    ? Fastify({ ...serverOptions, https: options.https })
    : Fastify(serverOptions)) as unknown as FastifyInstance;
  const identityLimiter = new FixedWindowRateLimiter(
    security.rateLimit.identity.limit,
    security.rateLimit.identity.windowMs,
    security.rateLimit.maxEntries,
    now,
  );
  const saveLimiter = new FixedWindowRateLimiter(
    security.rateLimit.save.limit,
    security.rateLimit.save.windowMs,
    security.rateLimit.maxEntries,
    now,
  );

  app.addHook("onRequest", async (request) => {
    const path = apiPath(request.url);

    if (!isApiPath(path)) {
      return;
    }

    if (
      MUTATING_METHODS.has(request.method) &&
      !isTrustedOrigin(request.headers.origin, request.headers.host, security)
    ) {
      throw new HttpError(
        403,
        "invalid_origin",
        "That request did not come from the game's origin.",
      );
    }

    const identityRequest = IDENTITY_PATHS.has(path);
    const limiter = identityRequest ? identityLimiter : saveLimiter;
    const key = identityRequest ? `ip:${request.ip}` : saveRateLimitKey(store, request);
    const decision = limiter.consume(key);

    if (!decision.allowed) {
      throw new HttpError(429, "rate_limited", "Too many requests; try again shortly.", {
        "retry-after": String(decision.retryAfterSeconds),
      });
    }
  });

  app.addHook("onSend", async (_request, reply, payload) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      reply.header(name, value);
    }

    if (security.hsts) {
      reply.header("strict-transport-security", HSTS_HEADER_VALUE);
    }

    return payload;
  });

  app.addHook("onClose", async () => {
    store.close();
  });

  function runMutation(
    playerId: string,
    request: FastifyRequest,
    handler: () => MutationResult,
  ): MutationResult {
    const key = idempotencyKey(request);
    const method = request.method;
    const path = request.url;

    return store.transaction(() => {
      const existing = store.getIdempotency(playerId, key);

      if (existing) {
        if (existing.method !== method || existing.path !== path) {
          throw new HttpError(
            409,
            "idempotency_conflict",
            "That idempotency key was already used for a different request.",
          );
        }

        return {
          statusCode: existing.statusCode,
          body: JSON.parse(existing.bodyJson) as unknown,
        };
      }

      const result = handler();
      store.putIdempotency(
        playerId,
        key,
        method,
        path,
        result.statusCode,
        JSON.stringify(result.body),
      );
      return result;
    });
  }

  function replyMutation(reply: FastifyReply, result: MutationResult): FastifyReply {
    return reply.code(result.statusCode).send(result.body);
  }

  function requireQuota(
    snapshotBytes: number,
    slots: number,
    currentBytes: number,
    currentSlotBytes = 0,
  ): void {
    if (snapshotBytes > store.options.maxSnapshotBytes) {
      throw new HttpError(413, "snapshot_too_large", "That save exceeds the snapshot size limit.");
    }

    if (slots > store.options.maxSlots) {
      throw new HttpError(
        429,
        "slot_quota",
        "That player already has the maximum number of slots.",
      );
    }

    if (currentBytes - currentSlotBytes + snapshotBytes > store.options.maxTotalBytes) {
      throw new HttpError(429, "byte_quota", "That player's save storage quota is full.");
    }
  }

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HttpError) {
      for (const [name, value] of Object.entries(error.headers)) {
        reply.header(name, value);
      }

      const body: ApiError = { error: error.message, code: error.code };
      return reply.code(error.statusCode).send(body);
    }

    const statusCode =
      typeof (error as { statusCode?: unknown }).statusCode === "number"
        ? (error as { statusCode: number }).statusCode
        : 500;

    if (statusCode === 413) {
      return reply.code(413).send({
        error: "The request payload is too large.",
        code: "payload_too_large",
      } satisfies ApiError);
    }

    if (statusCode === 400) {
      return reply.code(400).send({
        error: "The request payload is invalid.",
        code: "invalid_request",
      } satisfies ApiError);
    }

    return reply.code(500).send({
      error: "The save service could not complete that request.",
      code: "internal_error",
    } satisfies ApiError);
  });

  app.get("/health", async (): Promise<HealthResponse> => {
    return { ok: true, name: APP_NAME, version: APP_VERSION };
  });

  app.post("/v1/players", async (request, reply) => {
    const session = store.transaction(() => {
      const body = bodyRecord(request) as Partial<PlayerRequest>;
      const key = playerKey(body.key);
      const playerId = store.registerPlayer(key);
      return { playerId, token: store.createSession(playerId) };
    });
    setSessionCookie(reply, session.token, security.secureCookies);
    return reply.send({ playerId: session.playerId } satisfies PlayerResponse);
  });

  app.post("/v1/sessions", async (request, reply) => {
    const body = bodyRecord(request) as Partial<PlayerRequest>;
    const key = playerKey(body.key);
    const playerId = store.findPlayerId(key);

    if (!playerId) {
      throw new HttpError(401, "unknown_player", "That recovery code does not match a player.");
    }

    const token = store.createSession(playerId);
    setSessionCookie(reply, token, security.secureCookies);
    return reply.send({ playerId } satisfies PlayerResponse);
  });

  app.register(async (instance) => {
    instance.addContentTypeParser(
      "application/json",
      { parseAs: "string" },
      (_request, body, done) => {
        const text = String(body);

        if (text.length === 0) {
          done(null, undefined);
          return;
        }

        try {
          done(null, JSON.parse(text));
        } catch {
          const error = Object.assign(new Error("The request body is not valid JSON."), {
            statusCode: 400,
          });
          done(error, undefined);
        }
      },
    );

    instance.delete("/v1/player", async (request, reply) => {
      const session = requireSession(store, request);

      // Deleting the player removes every dependent row, including the
      // idempotency records, so a retry cannot replay a stored result. The
      // session is gone too, so a retry is rejected as unauthenticated.
      store.transaction(() => {
        store.deletePlayer(session.playerId);
      });

      clearSessionCookie(reply, security.secureCookies);
      return reply.send({
        deleted: true,
        playerId: session.playerId,
      } satisfies DeletePlayerResponse);
    });
  });

  app.get("/v1/games", async (request) => {
    const session = requireSession(store, request);
    const result = store.listGames(session.playerId);
    return {
      slots: result.slots,
      lease: result.lease,
      limits: store.limits,
    } satisfies ListGamesResponse;
  });

  app.post("/v1/games", async (request, reply) => {
    const session = requireSession(store, request);
    const body = bodyRecord(request) as Partial<CreateGameRequest>;
    const label = labelValue(body.label);
    const snapshot = snapshotValue(body.snapshot);
    const meta = snapshotMeta(snapshot.snapshot);

    const result = runMutation(session.playerId, request, () => {
      requireQuota(
        snapshot.bytes,
        store.slotCount(session.playerId) + 1,
        store.totalSnapshotBytes(session.playerId),
      );
      const row = store.insertSlot({
        playerId: session.playerId,
        label,
        seed: meta.seed,
        turn: meta.turn,
        area: meta.area,
        snapshot: snapshot.text,
        schemaVersion: snapshot.snapshot.schemaVersion,
        generatorVersion: snapshot.snapshot.generatorVersion,
        contentVersion: snapshot.snapshot.contentVersion,
      });

      return {
        statusCode: 201,
        body: { slot: store.slotSummary(row, session.playerId) } satisfies CreateGameResponse,
      };
    });

    return replyMutation(reply, result);
  });

  app.get("/v1/games/:id", async (request) => {
    const session = requireSession(store, request);
    const id = (request.params as { id: string }).id;
    const row = store.getSlotRow(session.playerId, id);

    if (!row) {
      throw new HttpError(404, "slot_not_found", "That game slot does not exist.");
    }

    const parsed = JSON.parse(row.snapshot) as unknown;
    const validation = validateSaveEnvelope(parsed, { allowLegacy: true });

    if (!validation.ok) {
      throw new HttpError(500, "corrupt_slot", "That slot's saved state is invalid.");
    }

    return {
      slot: store.slotSummary(row, session.playerId),
      snapshot: validation.save,
    } satisfies LoadGameResponse;
  });

  app.put("/v1/games/:id", async (request, reply) => {
    const session = requireSession(store, request);
    const id = (request.params as { id: string }).id;
    const body = bodyRecord(request) as Partial<SaveGameRequest>;
    const expectedRevision = integerValue(body.expectedRevision, "expectedRevision", 1);
    const fencingToken = integerValue(body.fencingToken, "fencingToken", 1);
    const instance = clientInstance(body.clientInstanceId);
    const snapshot = snapshotValue(body.snapshot);
    const meta = snapshotMeta(snapshot.snapshot);

    const result = runMutation(session.playerId, request, () => {
      const row = store.getSlotRow(session.playerId, id);

      if (!row) {
        throw new HttpError(404, "slot_not_found", "That game slot does not exist.");
      }

      const lease = store.activeLeaseRow(session.playerId);

      if (
        !lease ||
        lease.slot_id !== id ||
        lease.session_id !== session.sessionId ||
        lease.client_instance_id !== instance ||
        lease.fencing_token !== fencingToken
      ) {
        throw new HttpError(
          412,
          "lease_required",
          "That save is not covered by the active play lease.",
        );
      }

      if (row.revision !== expectedRevision) {
        throw new HttpError(409, "revision_conflict", "That save is based on an older revision.");
      }

      requireQuota(
        snapshot.bytes,
        store.slotCount(session.playerId),
        store.totalSnapshotBytes(session.playerId),
        Buffer.byteLength(row.snapshot, "utf8"),
      );
      const updated = store.updateSlotSnapshot(session.playerId, id, {
        seed: meta.seed,
        turn: meta.turn,
        area: meta.area,
        snapshot: snapshot.text,
        schemaVersion: snapshot.snapshot.schemaVersion,
        generatorVersion: snapshot.snapshot.generatorVersion,
        contentVersion: snapshot.snapshot.contentVersion,
      });

      return {
        statusCode: 200,
        body: { slot: store.slotSummary(updated, session.playerId) } satisfies SaveGameResponse,
      };
    });

    return replyMutation(reply, result);
  });

  app.delete("/v1/games/:id", async (request, reply) => {
    const session = requireSession(store, request);
    const id = (request.params as { id: string }).id;
    const body = bodyRecord(request) as Partial<DeleteGameRequest>;
    const expectedRevision = integerValue(body.expectedRevision, "expectedRevision", 1);
    const instance = clientInstance(body.clientInstanceId);
    const fencingToken =
      body.fencingToken === undefined
        ? undefined
        : integerValue(body.fencingToken, "fencingToken", 1);

    const result = runMutation(session.playerId, request, () => {
      const row = store.getSlotRow(session.playerId, id);

      if (!row) {
        throw new HttpError(404, "slot_not_found", "That game slot does not exist.");
      }

      if (row.revision !== expectedRevision) {
        throw new HttpError(409, "revision_conflict", "That delete is based on an older revision.");
      }

      const activeLease = store.activeLeaseRow(session.playerId);

      if (activeLease && activeLease.slot_id === id) {
        if (
          activeLease.session_id !== session.sessionId ||
          activeLease.client_instance_id !== instance ||
          fencingToken === undefined ||
          activeLease.fencing_token !== fencingToken
        ) {
          throw new HttpError(
            412,
            "lease_required",
            "Delete the leased slot only with its current lease and fencing token.",
          );
        }
      }

      store.deleteSlotRow(session.playerId, id);
      const leaseRow = store.getLeaseRow(session.playerId);

      if (leaseRow?.slot_id === id) {
        store.releaseLease(session.playerId);
      }

      return {
        statusCode: 200,
        body: { deleted: true, slotId: id } satisfies DeleteGameResponse,
      };
    });

    return replyMutation(reply, result);
  });

  app.post("/v1/games/:id/lease", async (request, reply) => {
    const session = requireSession(store, request);
    const id = (request.params as { id: string }).id;
    const body = bodyRecord(request) as Partial<LeaseRequest>;
    const action = body.action;

    if (
      action !== "acquire" &&
      action !== "heartbeat" &&
      action !== "release" &&
      action !== "takeover"
    ) {
      throw new HttpError(400, "invalid_action", "Unknown lease action.");
    }

    const instance = clientInstance(body.clientInstanceId);
    const requestedToken =
      body.fencingToken === undefined
        ? undefined
        : integerValue(body.fencingToken, "fencingToken", 1);

    const result = runMutation(session.playerId, request, () => {
      const row = store.getSlotRow(session.playerId, id);

      if (!row) {
        throw new HttpError(404, "slot_not_found", "That game slot does not exist.");
      }

      const lease = store.getLeaseRow(session.playerId);
      const now = store.nowMs();
      const active =
        lease && lease.slot_id && lease.session_id && lease.expires_at > now ? lease : null;

      if (action === "heartbeat") {
        if (
          !active ||
          active.slot_id !== id ||
          active.session_id !== session.sessionId ||
          active.client_instance_id !== instance ||
          requestedToken === undefined ||
          active.fencing_token !== requestedToken
        ) {
          throw new HttpError(412, "lease_required", "That heartbeat is not for the active lease.");
        }

        store.upsertLease(
          session.playerId,
          id,
          session.sessionId,
          instance,
          active.fencing_token,
          now + store.options.leaseTtlMs,
        );
        store.touchLastPlayed(session.playerId, id);
        return {
          statusCode: 200,
          body: { lease: leaseValue(store, session.playerId) } satisfies LeaseResponse,
        };
      }

      if (action === "release") {
        if (
          !active ||
          active.slot_id !== id ||
          active.session_id !== session.sessionId ||
          active.client_instance_id !== instance ||
          requestedToken === undefined ||
          active.fencing_token !== requestedToken
        ) {
          throw new HttpError(412, "lease_required", "That release is not for the active lease.");
        }

        store.releaseLease(session.playerId);
        return {
          statusCode: 200,
          body: { lease: null } satisfies LeaseResponse,
        };
      }

      if (active) {
        if (active.slot_id !== id) {
          throw new HttpError(
            409,
            "active_lease",
            "This player is already playing another slot; switch slots instead.",
          );
        }

        const sameOwner =
          active.session_id === session.sessionId && active.client_instance_id === instance;

        if (sameOwner) {
          store.upsertLease(
            session.playerId,
            id,
            session.sessionId,
            instance,
            active.fencing_token,
            now + store.options.leaseTtlMs,
          );
          store.touchLastPlayed(session.playerId, id);
          return {
            statusCode: 200,
            body: { lease: leaseValue(store, session.playerId) } satisfies LeaseResponse,
          };
        }

        if (action !== "takeover") {
          throw new HttpError(409, "lease_held", "Another client is already playing this slot.");
        }

        const token = active.fencing_token + 1;
        store.upsertLease(
          session.playerId,
          id,
          session.sessionId,
          instance,
          token,
          now + store.options.leaseTtlMs,
        );
        store.touchLastPlayed(session.playerId, id);
        return {
          statusCode: 200,
          body: { lease: leaseValue(store, session.playerId) } satisfies LeaseResponse,
        };
      }

      const token = (lease?.fencing_token ?? 0) + 1;
      store.upsertLease(
        session.playerId,
        id,
        session.sessionId,
        instance,
        token,
        now + store.options.leaseTtlMs,
      );
      store.touchLastPlayed(session.playerId, id);
      return {
        statusCode: 200,
        body: { lease: leaseValue(store, session.playerId) } satisfies LeaseResponse,
      };
    });

    return replyMutation(reply, result);
  });

  app.post("/v1/games/:id/switch", async (request, reply) => {
    const session = requireSession(store, request);
    const targetId = (request.params as { id: string }).id;
    const body = bodyRecord(request) as Partial<SwitchGameRequest>;
    const fromSlotId = body.fromSlotId;

    if (fromSlotId !== null && typeof fromSlotId !== "string") {
      throw new HttpError(400, "invalid_request", "fromSlotId must be a slot id or null.");
    }

    const instance = clientInstance(body.clientInstanceId);
    let expectedRevision: number | null = null;
    let fencingToken: number | null = null;
    let snapshot: ReturnType<typeof snapshotValue> | null = null;

    if (fromSlotId) {
      expectedRevision = integerValue(body.expectedRevision, "expectedRevision", 1);
      fencingToken = integerValue(body.fencingToken, "fencingToken", 1);
      snapshot = snapshotValue(body.snapshot);
    }

    const result = runMutation(session.playerId, request, () => {
      const target = store.getSlotRow(session.playerId, targetId);

      if (!target) {
        throw new HttpError(404, "slot_not_found", "The target game slot does not exist.");
      }

      if (fromSlotId === targetId) {
        throw new HttpError(409, "same_slot", "A switch needs two different game slots.");
      }

      const lease = store.getLeaseRow(session.playerId);
      const now = store.nowMs();
      const active = lease && lease.slot_id && lease.expires_at > now ? lease : null;

      if (!fromSlotId) {
        if (active) {
          throw new HttpError(
            409,
            "active_lease",
            "This player is already playing a slot; switch from it or park it first.",
          );
        }

        const token = (lease?.fencing_token ?? 0) + 1;
        store.upsertLease(
          session.playerId,
          targetId,
          session.sessionId,
          instance,
          token,
          now + store.options.leaseTtlMs,
        );
        store.touchLastPlayed(session.playerId, targetId);

        return {
          statusCode: 200,
          body: {
            savedSlot: null,
            targetSlot: store.slotSummary(target, session.playerId),
            lease: leaseValue(store, session.playerId)!,
          } satisfies SwitchGameResponse,
        };
      }

      if (
        !active ||
        active.slot_id !== fromSlotId ||
        active.session_id !== session.sessionId ||
        active.client_instance_id !== instance ||
        active.fencing_token !== fencingToken
      ) {
        throw new HttpError(412, "lease_required", "That switch is not for the active lease.");
      }

      const from = store.getSlotRow(session.playerId, fromSlotId!);

      if (!from) {
        throw new HttpError(404, "slot_not_found", "The current game slot does not exist.");
      }

      if (from.revision !== expectedRevision) {
        throw new HttpError(409, "revision_conflict", "That switch is based on an older revision.");
      }

      if (!snapshot) {
        throw new HttpError(400, "invalid_snapshot", "A switch from a slot needs a save snapshot.");
      }

      requireQuota(
        snapshot.bytes,
        store.slotCount(session.playerId),
        store.totalSnapshotBytes(session.playerId),
        Buffer.byteLength(from.snapshot, "utf8"),
      );
      const meta = snapshotMeta(snapshot.snapshot);
      const updated = store.updateSlotSnapshot(session.playerId, fromSlotId!, {
        seed: meta.seed,
        turn: meta.turn,
        area: meta.area,
        snapshot: snapshot.text,
        schemaVersion: snapshot.snapshot.schemaVersion,
        generatorVersion: snapshot.snapshot.generatorVersion,
        contentVersion: snapshot.snapshot.contentVersion,
      });
      const token = active.fencing_token + 1;
      store.upsertLease(
        session.playerId,
        targetId,
        session.sessionId,
        instance,
        token,
        now + store.options.leaseTtlMs,
      );
      store.touchLastPlayed(session.playerId, targetId);
      const targetAfterLease = store.getSlotRow(session.playerId, targetId)!;

      return {
        statusCode: 200,
        body: {
          savedSlot: store.slotSummary(updated, session.playerId),
          targetSlot: store.slotSummary(targetAfterLease, session.playerId),
          lease: leaseValue(store, session.playerId)!,
        } satisfies SwitchGameResponse,
      };
    });

    return replyMutation(reply, result);
  });

  if (staticSite) {
    installStaticSite(app, staticSite);
  }

  return app;
}

export type { LeaseAction, SlotSummary };
