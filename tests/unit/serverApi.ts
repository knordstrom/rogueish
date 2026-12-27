import { randomUUID } from "node:crypto";
import { IDEMPOTENCY_HEADER } from "@rogueish/shared";
import type {
  CreateGameResponse,
  DeleteGameResponse,
  DeletePlayerResponse,
  LeaseResponse,
  ListGamesResponse,
  LoadGameResponse,
  PlayerResponse,
  SaveEnvelope,
  SaveGameResponse,
  SwitchGameResponse,
} from "@rogueish/shared";
import { buildApp } from "../../server/src/app.js";
import { SaveApiError } from "../../src/platform/api";
import type { RemoteApi } from "../../src/platform/api";
import type { GameState } from "../../src/engine/game";

type ServerApp = ReturnType<typeof buildApp>;

function setCookieFrom(headers: Record<string, unknown>): string | null | undefined {
  const header = headers["set-cookie"];

  if (header === undefined) {
    return undefined;
  }

  const first = Array.isArray(header) ? header[0] : header;

  if (typeof first !== "string") {
    return null;
  }

  const pair = first.split(";")[0]!;

  // The server clears the session with an empty value and Max-Age=0. Mirror a browser
  // dropping the cookie so tests can observe the unauthenticated state after deletion.
  return pair.endsWith("=") ? null : pair;
}

export function createServerApi(app: ServerApp): RemoteApi {
  let cookie: string | null = null;

  async function call<T>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    url: string,
    payload?: unknown,
    idempotencyKey?: string,
  ): Promise<T> {
    const headers: Record<string, string> = {};

    if (cookie) {
      headers.cookie = cookie;
    }

    if (idempotencyKey) {
      headers[IDEMPOTENCY_HEADER] = idempotencyKey;
    }

    const response = await app.inject({
      method,
      url,
      headers,
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
    const nextCookie = setCookieFrom(response.headers);

    if (nextCookie !== undefined) {
      cookie = nextCookie;
    }

    if (response.statusCode >= 400) {
      const body = response.json<{ error?: string; code?: string }>();
      throw new SaveApiError(
        response.statusCode,
        body.code ?? "request_failed",
        body.error ?? `Request failed with ${response.statusCode}.`,
      );
    }

    return response.json<T>();
  }

  return {
    getGames: () => call<ListGamesResponse>("GET", "/v1/games"),
    registerPlayer: (key: string) => call<PlayerResponse>("POST", "/v1/players", { key }),
    createSession: (key: string) => call<PlayerResponse>("POST", "/v1/sessions", { key }),
    createGame: (label: string, snapshot: SaveEnvelope<GameState>, idempotencyKey?: string) =>
      call<CreateGameResponse>(
        "POST",
        "/v1/games",
        { label, snapshot },
        idempotencyKey ?? randomUUID(),
      ),
    loadGame: (id: string) => call<LoadGameResponse>("GET", `/v1/games/${encodeURIComponent(id)}`),
    saveGame: (id, body, idempotencyKey) =>
      call<SaveGameResponse>(
        "PUT",
        `/v1/games/${encodeURIComponent(id)}`,
        body,
        idempotencyKey ?? randomUUID(),
      ),
    deleteGame: (id, body, idempotencyKey) =>
      call<DeleteGameResponse>(
        "DELETE",
        `/v1/games/${encodeURIComponent(id)}`,
        body,
        idempotencyKey ?? randomUUID(),
      ),
    deletePlayer: () => call<DeletePlayerResponse>("DELETE", "/v1/player"),
    leaseGame: (id, body, idempotencyKey) =>
      call<LeaseResponse>(
        "POST",
        `/v1/games/${encodeURIComponent(id)}/lease`,
        body,
        idempotencyKey ?? randomUUID(),
      ),
    switchGame: (targetId, body, idempotencyKey) =>
      call<SwitchGameResponse>(
        "POST",
        `/v1/games/${encodeURIComponent(targetId)}/switch`,
        body,
        idempotencyKey ?? randomUUID(),
      ),
  };
}

export { buildApp };
export type { ServerApp };
