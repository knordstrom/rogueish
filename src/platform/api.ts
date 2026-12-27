import { IDEMPOTENCY_HEADER } from "@rogueish/shared";
import type {
  ApiError,
  CreateGameRequest,
  CreateGameResponse,
  DeleteGameRequest,
  DeleteGameResponse,
  DeletePlayerResponse,
  LeaseRequest,
  LeaseResponse,
  ListGamesResponse,
  LoadGameResponse,
  PlayerRequest,
  PlayerResponse,
  SaveGameRequest,
  SaveGameResponse,
  SaveEnvelope,
  SwitchGameRequest,
  SwitchGameResponse,
} from "@rogueish/shared";
import type { GameState } from "../engine/game";

const REQUEST_TIMEOUT_MS = 5000;
const API_BASE = "";

export class SaveApiError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function isSaveApiError(error: unknown): error is SaveApiError {
  return error instanceof SaveApiError;
}

function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

function isNetworkFailure(error: SaveApiError): boolean {
  return error.code === "network_error" || error.code === "timeout";
}

async function request<T>(
  path: string,
  init: RequestInit,
  options: { mutation?: boolean; idempotencyKey?: string } = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");

  if (options.mutation) {
    headers.set(IDEMPOTENCY_HEADER, options.idempotencyKey ?? newIdempotencyKey());
  }

  const attempts = options.mutation ? 2 : 1;
  let lastError: SaveApiError | null = null;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${API_BASE}${path}`, {
        ...init,
        headers,
        credentials: "same-origin",
        signal: controller.signal,
      });

      if (!response.ok) {
        let body: Partial<ApiError> = {};
        try {
          body = (await response.json()) as Partial<ApiError>;
        } catch {
          // The status code still carries the failure.
        }

        throw new SaveApiError(
          response.status,
          typeof body.code === "string" ? body.code : "request_failed",
          typeof body.error === "string" ? body.error : `Request failed with ${response.status}.`,
        );
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof SaveApiError) {
        if (!isNetworkFailure(error)) {
          throw error;
        }
        lastError = error;
      } else {
        const aborted = error instanceof DOMException && error.name === "AbortError";
        lastError = new SaveApiError(
          0,
          aborted ? "timeout" : "network_error",
          aborted ? "The save service did not answer in time." : "The save service is unreachable.",
        );
      }
    } finally {
      window.clearTimeout(timeout);
    }
  }

  throw lastError ?? new SaveApiError(0, "network_error", "The save service is unreachable.");
}

function jsonBody(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}

export async function getGames(): Promise<ListGamesResponse> {
  return request<ListGamesResponse>("/v1/games", { method: "GET" });
}

export async function registerPlayer(key: string): Promise<PlayerResponse> {
  return request<PlayerResponse>("/v1/players", jsonBody("POST", { key } satisfies PlayerRequest), {
    mutation: true,
  });
}

export async function createSession(key: string): Promise<PlayerResponse> {
  return request<PlayerResponse>(
    "/v1/sessions",
    jsonBody("POST", { key } satisfies PlayerRequest),
    { mutation: true },
  );
}

export async function createGame(
  label: string,
  snapshot: SaveEnvelope<GameState>,
  idempotencyKey?: string,
): Promise<CreateGameResponse> {
  return request<CreateGameResponse>(
    "/v1/games",
    jsonBody("POST", { label, snapshot } satisfies CreateGameRequest),
    { mutation: true, idempotencyKey },
  );
}

export async function loadGame(id: string): Promise<LoadGameResponse> {
  return request<LoadGameResponse>(`/v1/games/${encodeURIComponent(id)}`, {
    method: "GET",
  });
}

export async function saveGame(
  id: string,
  body: SaveGameRequest,
  idempotencyKey?: string,
): Promise<SaveGameResponse> {
  return request<SaveGameResponse>(`/v1/games/${encodeURIComponent(id)}`, jsonBody("PUT", body), {
    mutation: true,
    idempotencyKey,
  });
}

export async function deleteGame(
  id: string,
  body: DeleteGameRequest,
  idempotencyKey?: string,
): Promise<DeleteGameResponse> {
  return request<DeleteGameResponse>(
    `/v1/games/${encodeURIComponent(id)}`,
    jsonBody("DELETE", body),
    { mutation: true, idempotencyKey },
  );
}

/**
 * Deletes the authenticated player and every server row that belongs to it, and clears the
 * session cookie. This deliberately sends one request with no idempotency key: the server deletes
 * the idempotency records and session along with the player, so an automatic retry cannot be
 * authenticated and must not be attempted. The caller decides whether the failure is ambiguous.
 */
export async function deletePlayer(): Promise<DeletePlayerResponse> {
  return request<DeletePlayerResponse>("/v1/player", { method: "DELETE" });
}

export async function leaseGame(
  id: string,
  body: LeaseRequest,
  idempotencyKey?: string,
): Promise<LeaseResponse> {
  return request<LeaseResponse>(
    `/v1/games/${encodeURIComponent(id)}/lease`,
    jsonBody("POST", body),
    { mutation: true, idempotencyKey },
  );
}

export async function switchGame(
  targetId: string,
  body: SwitchGameRequest,
  idempotencyKey?: string,
): Promise<SwitchGameResponse> {
  return request<SwitchGameResponse>(
    `/v1/games/${encodeURIComponent(targetId)}/switch`,
    jsonBody("POST", body),
    { mutation: true, idempotencyKey },
  );
}

export interface RemoteApi {
  getGames: typeof getGames;
  registerPlayer: typeof registerPlayer;
  createSession: typeof createSession;
  createGame: typeof createGame;
  loadGame: typeof loadGame;
  saveGame: typeof saveGame;
  deleteGame: typeof deleteGame;
  deletePlayer: typeof deletePlayer;
  leaseGame: typeof leaseGame;
  switchGame: typeof switchGame;
}

export const browserApi: RemoteApi = {
  getGames,
  registerPlayer,
  createSession,
  createGame,
  loadGame,
  saveGame,
  deleteGame,
  deletePlayer,
  leaseGame,
  switchGame,
};
