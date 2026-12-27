import { afterEach, describe, expect, it, vi } from "vitest";
import { IDEMPOTENCY_HEADER } from "@rogueish/shared";
import {
  SaveApiError,
  browserApi,
  createGame,
  createSession,
  deleteGame,
  deletePlayer,
  getGames,
  isSaveApiError,
  leaseGame,
  loadGame,
  registerPlayer,
  saveGame,
  switchGame,
} from "../../src/platform/api";
import { createSave } from "../../src/platform/saveFormat";
import { createGame as createGameState } from "../../src/engine/game";

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function requestInfo(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  const body = typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : null;
  return {
    url: String(input),
    method: init?.method,
    headers,
    body,
    credentials: init?.credentials,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("browser save API", () => {
  it("sends JSON with credentials and an idempotency key for every mutation", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = requestInfo(input, init);

      if (request.url === "/v1/games" && request.method === "GET") {
        return jsonResponse(200, { slots: [], lease: null, limits: null });
      }

      if (request.url === "/v1/players" || request.url === "/v1/sessions") {
        return jsonResponse(200, { playerId: "player-1" });
      }

      if (request.method === "POST" && request.url === "/v1/games") {
        return jsonResponse(201, { slot: { id: "slot-1" } });
      }

      if (request.method === "GET") {
        return jsonResponse(200, { slot: { id: "slot-1" }, snapshot: null });
      }

      if (request.url.endsWith("/lease")) {
        return jsonResponse(200, { lease: null });
      }

      if (request.url.endsWith("/switch")) {
        return jsonResponse(200, {
          savedSlot: null,
          targetSlot: { id: "slot-2" },
          lease: { slotId: "slot-2", fencingToken: 2, expiresAt: 1, clientInstanceId: "tab-1" },
        });
      }

      if (request.method === "DELETE") {
        return jsonResponse(200, { deleted: true, slotId: "slot-1" });
      }

      return jsonResponse(200, { slot: { id: "slot-1" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    await getGames();
    await registerPlayer("unit-test-player-code-0123456789abcdef0123456789abcdef");
    await createSession("unit-test-player-code-0123456789abcdef0123456789abcdef");

    const game = createGameState(12345);
    const snapshot = createSave(game, "2026-12-26T00:00:00.000Z");
    await createGame("Run 1", snapshot);
    await loadGame("slot-1");
    await saveGame("slot-1", {
      expectedRevision: 1,
      fencingToken: 1,
      clientInstanceId: "tab-1",
      snapshot,
    });
    await deleteGame("slot-1", { expectedRevision: 2, clientInstanceId: "tab-1" });
    await leaseGame("slot-1", { action: "acquire", clientInstanceId: "tab-1" });
    await switchGame("slot-2", {
      fromSlotId: "slot-1",
      expectedRevision: 2,
      fencingToken: 1,
      clientInstanceId: "tab-1",
      snapshot,
    });

    expect(fetchMock).toHaveBeenCalledTimes(9);
    const requests = fetchMock.mock.calls.map(([input, init]) => requestInfo(input, init));
    const mutationRequests = requests.filter((request) => request.method !== "GET");
    expect(mutationRequests.every((request) => request.headers.has(IDEMPOTENCY_HEADER))).toBe(true);
    expect(mutationRequests.every((request) => request.credentials === "same-origin")).toBe(true);
    expect(requests.find((request) => request.url === "/v1/games")).toMatchObject({
      method: "GET",
    });
    expect(requests.some((request) => request.url === "/v1/games/slot-1/lease")).toBe(true);
    expect(requests.some((request) => request.url === "/v1/games/slot-2/switch")).toBe(true);
    expect(requests.find((request) => request.url === "/v1/players")?.body).toMatchObject({
      key: "unit-test-player-code-0123456789abcdef0123456789abcdef",
    });
    expect(browserApi.getGames).toBeTypeOf("function");
  });

  it("deletes the player with credentials and without an idempotency retry key", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse(200, { deleted: true, playerId: "player-1" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await deletePlayer();

    expect(result).toEqual({ deleted: true, playerId: "player-1" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [input, init] = fetchMock.mock.calls[0]!;
    const request = requestInfo(input, init);
    expect(request).toMatchObject({
      url: "/v1/player",
      method: "DELETE",
      credentials: "same-origin",
    });
    expect(request.headers.has(IDEMPOTENCY_HEADER)).toBe(false);
    expect(browserApi.deletePlayer).toBeTypeOf("function");
  });

  it("does not retry a delete-player failure and maps a 401 session error", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(401, {
        error: "A session is required.",
        code: "unauthenticated",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const error = await deletePlayer().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(SaveApiError);
    expect(error).toMatchObject({
      statusCode: 401,
      code: "unauthenticated",
      message: "A session is required.",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports an unreachable delete-player service after one attempt", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("offline");
    });
    vi.stubGlobal("fetch", fetchMock);

    const error = await deletePlayer().catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "network_error", statusCode: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps structured errors and does not retry them", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(409, { error: "That save is stale.", code: "revision_conflict" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const error = await saveGame(
      "slot-1",
      {
        expectedRevision: 1,
        fencingToken: 1,
        clientInstanceId: "tab-1",
        snapshot: createSave(createGameState(12345)),
      },
      "idem-1",
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(SaveApiError);
    expect(isSaveApiError(error)).toBe(true);
    expect(error).toMatchObject({
      statusCode: 409,
      code: "revision_conflict",
      message: "That save is stale.",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries a network failure with the same idempotency key", async () => {
    let calls = 0;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;

      if (calls === 1) {
        throw new TypeError("offline");
      }

      expect(new Headers(init?.headers).get(IDEMPOTENCY_HEADER)).toBe("same-key");
      return jsonResponse(200, { slot: { id: "slot-1" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await saveGame(
      "slot-1",
      {
        expectedRevision: 1,
        fencingToken: 1,
        clientInstanceId: "tab-1",
        snapshot: createSave(createGameState(12345)),
      },
      "same-key",
    );

    expect(result).toEqual({ slot: { id: "slot-1" } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const keys = fetchMock.mock.calls.map(([, init]) =>
      new Headers(init?.headers).get(IDEMPOTENCY_HEADER),
    );
    expect(keys).toEqual(["same-key", "same-key"]);
  });

  it("reports an unreachable service after the mutation retry is exhausted", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("offline");
    });
    vi.stubGlobal("fetch", fetchMock);

    const error = await registerPlayer(
      "unit-test-player-code-0123456789abcdef0123456789abcdef",
    ).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: "network_error", statusCode: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back to the HTTP status when an error body is not JSON", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: false,
      status: 500,
      json: async () => {
        throw new Error("not JSON");
      },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const error = await getGames().catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      statusCode: 500,
      code: "request_failed",
      message: "Request failed with 500.",
    });
  });

  it("aborts a request that exceeds the timeout, retries it, and reports a timeout", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        const signal = init?.signal as AbortSignal;
        signal.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const pending = saveGame(
        "slot-1",
        {
          expectedRevision: 1,
          fencingToken: 1,
          clientInstanceId: "tab-1",
          snapshot: createSave(createGameState(12345)),
        },
        "timeout-key",
      ).catch((caught: unknown) => caught);

      await vi.advanceTimersByTimeAsync(5000);
      await vi.advanceTimersByTimeAsync(5000);
      const error = await pending;

      expect(error).toMatchObject({ code: "timeout", statusCode: 0 });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
