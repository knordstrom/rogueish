import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { IDEMPOTENCY_HEADER } from "@rogueish/shared";
import type { SaveEnvelope } from "@rogueish/shared";
import { buildApp } from "../src/app.js";

// Local targets are 500 ms; these CI ceilings are deliberately generous.
const SAVE_ACK_CI_LIMIT_MS = 2000;
const SLOT_LIST_CI_LIMIT_MS = 2000;
const SAVE_SAMPLES = 20;
const SLOT_LIST_SAMPLES = 20;
const SLOT_COUNT = 8;

// A real Act 4 save fixture (about 125 kB) is a representative mid-run payload
// for validation, SQLite writes, idempotency records, and response serialization.
const representativeSnapshot = JSON.parse(
  readFileSync(new URL("../../tests/e2e/act4-snapshot.json", import.meta.url), "utf8"),
) as SaveEnvelope;

const cleanups: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()!();
  }
});

interface TimingSummary {
  samples: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
}

function percentile(sorted: readonly number[], fraction: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1));
  return sorted[index]!;
}

function summarizeTimings(samples: readonly number[]): TimingSummary {
  const sorted = [...samples].sort((left, right) => left - right);

  return {
    samples: sorted.length,
    medianMs: percentile(sorted, 0.5),
    p95Ms: percentile(sorted, 0.95),
    maxMs: sorted[sorted.length - 1]!,
  };
}

function formatSummary(label: string, summary: TimingSummary): string {
  return (
    `[performance] ${label}: median ${summary.medianMs.toFixed(2)} ms, ` +
    `p95 ${summary.p95Ms.toFixed(2)} ms, max ${summary.maxMs.toFixed(2)} ms ` +
    `(${summary.samples} samples)`
  );
}

async function startServer(): Promise<string> {
  const directory = mkdtempSync(join(tmpdir(), "rogueish-performance-"));
  const app = buildApp({
    dbPath: join(directory, "performance.sqlite"),
    leaseTtlMs: 300_000,
  });

  await app.listen({ host: "127.0.0.1", port: 0 });
  cleanups.push(async () => {
    await app.close();
    rmSync(directory, { recursive: true, force: true });
  });

  const address = app.server.address();

  if (!address || typeof address === "string") {
    throw new Error("The performance test server did not expose a TCP address.");
  }

  return `http://127.0.0.1:${address.port}`;
}

interface TimedResponse {
  durationMs: number;
  status: number;
  text: string;
  headers: Headers;
}

async function timedRequest(
  baseUrl: string,
  method: "GET" | "POST" | "PUT",
  path: string,
  options: { cookie?: string; idempotencyKey?: string; body?: string } = {},
): Promise<TimedResponse> {
  const headers: Record<string, string> = {};

  if (options.cookie) {
    headers.cookie = options.cookie;
  }

  if (options.idempotencyKey) {
    headers[IDEMPOTENCY_HEADER] = options.idempotencyKey;
  }

  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
  }

  const started = performance.now();
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: options.body }),
  });
  const text = await response.text();

  return {
    durationMs: performance.now() - started,
    status: response.status,
    text,
    headers: response.headers,
  };
}

async function register(baseUrl: string): Promise<string> {
  const response = await timedRequest(baseUrl, "POST", "/v1/players", {
    body: JSON.stringify({ key: randomBytes(32).toString("base64url") }),
  });

  expect(response.status).toBe(200);
  const cookie = response.headers.get("set-cookie")?.split(";")[0];

  if (!cookie) {
    throw new Error("The performance test player did not receive a session cookie.");
  }

  return cookie;
}

interface Slot {
  id: string;
  revision: number;
}

async function createSlot(baseUrl: string, cookie: string, label: string): Promise<Slot> {
  const response = await timedRequest(baseUrl, "POST", "/v1/games", {
    cookie,
    idempotencyKey: randomUUID(),
    body: JSON.stringify({ label, snapshot: representativeSnapshot }),
  });

  expect(response.status).toBe(201);
  return (JSON.parse(response.text) as { slot: Slot }).slot;
}

async function acquireLease(
  baseUrl: string,
  cookie: string,
  slotId: string,
  clientInstanceId: string,
): Promise<{ fencingToken: number }> {
  const response = await timedRequest(baseUrl, "POST", `/v1/games/${slotId}/lease`, {
    cookie,
    idempotencyKey: randomUUID(),
    body: JSON.stringify({ action: "acquire", clientInstanceId }),
  });

  expect(response.status).toBe(200);
  return (JSON.parse(response.text) as { lease: { fencingToken: number } }).lease;
}

describe("server request/response performance budgets", () => {
  it("acknowledges a representative server save within the CI budget", async () => {
    const baseUrl = await startServer();
    const cookie = await register(baseUrl);
    const slot = await createSlot(baseUrl, cookie, "Performance save");
    const clientInstanceId = randomUUID();
    const lease = await acquireLease(baseUrl, cookie, slot.id, clientInstanceId);
    let revision = slot.revision;

    async function saveOnce(): Promise<number> {
      const body = JSON.stringify({
        expectedRevision: revision,
        fencingToken: lease.fencingToken,
        clientInstanceId,
        snapshot: representativeSnapshot,
      });
      const response = await timedRequest(baseUrl, "PUT", `/v1/games/${slot.id}`, {
        cookie,
        idempotencyKey: randomUUID(),
        body,
      });

      expect(response.status).toBe(200);
      revision = (JSON.parse(response.text) as { slot: Slot }).slot.revision;
      return response.durationMs;
    }

    await saveOnce();
    await saveOnce();

    const samples: number[] = [];

    for (let index = 0; index < SAVE_SAMPLES; index += 1) {
      samples.push(await saveOnce());
    }

    const summary = summarizeTimings(samples);
    console.info(formatSummary("server save acknowledgement", summary));
    expect(summary.medianMs).toBeLessThan(SAVE_ACK_CI_LIMIT_MS);
    expect(summary.p95Ms).toBeLessThan(SAVE_ACK_CI_LIMIT_MS);
  }, 30_000);

  it("lists a full set of slots within the CI budget", async () => {
    const baseUrl = await startServer();
    const cookie = await register(baseUrl);

    for (let index = 0; index < SLOT_COUNT; index += 1) {
      await createSlot(baseUrl, cookie, `Performance slot ${index + 1}`);
    }

    async function listOnce(): Promise<number> {
      const response = await timedRequest(baseUrl, "GET", "/v1/games", { cookie });

      expect(response.status).toBe(200);
      expect((JSON.parse(response.text) as { slots: unknown[] }).slots).toHaveLength(SLOT_COUNT);
      return response.durationMs;
    }

    await listOnce();
    await listOnce();

    const samples: number[] = [];

    for (let index = 0; index < SLOT_LIST_SAMPLES; index += 1) {
      samples.push(await listOnce());
    }

    const summary = summarizeTimings(samples);
    console.info(formatSummary("slot list load", summary));
    expect(summary.medianMs).toBeLessThan(SLOT_LIST_CI_LIMIT_MS);
    expect(summary.p95Ms).toBeLessThan(SLOT_LIST_CI_LIMIT_MS);
  }, 30_000);
});
