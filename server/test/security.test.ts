import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { BuildAppOptions } from "../src/app.js";
import { FixedWindowRateLimiter, readSecurityEnv } from "../src/security.js";

type App = ReturnType<typeof buildApp>;

const cleanups: Array<() => Promise<void> | void> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()!();
  }
});

function tempDatabase(): string {
  const directory = mkdtempSync(join(tmpdir(), "rogueish-security-"));
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  return join(directory, "security.sqlite");
}

function testApp(options: BuildAppOptions = {}): App {
  const app = buildApp({ ...options, dbPath: options.dbPath ?? tempDatabase() });
  cleanups.push(() => app.close());
  return app;
}

function freshKey(): string {
  return randomBytes(32).toString("base64url");
}

function cookieHeader(response: { headers: Record<string, unknown> }): string {
  const header = response.headers["set-cookie"];
  const value = Array.isArray(header) ? header[0] : header;

  if (typeof value !== "string") {
    throw new Error("response did not set a session cookie");
  }

  return value;
}

async function registerResponse(app: App, key = freshKey(), headers: Record<string, string> = {}) {
  return app.inject({
    method: "POST",
    url: "/v1/players",
    headers,
    payload: { key },
  });
}

async function register(app: App, key = freshKey()): Promise<{ key: string; cookie: string }> {
  const response = await registerResponse(app, key);
  expect(response.statusCode).toBe(200);
  return { key, cookie: cookieHeader(response).split(";")[0]! };
}

describe("session cookies", () => {
  it("marks the session cookie Secure only when configured and clears it with matching attributes", async () => {
    const plainApp = testApp();
    const plain = await registerResponse(plainApp, freshKey());
    expect(plain.statusCode).toBe(200);
    const plainCookie = cookieHeader(plain);
    expect(plainCookie).toContain("HttpOnly");
    expect(plainCookie).toContain("SameSite=Lax");
    expect(plainCookie).toContain("Path=/");
    expect(plainCookie).toContain("Max-Age=");
    expect(plainCookie).not.toContain("Secure");

    const secureApp = testApp({ secureCookies: true });
    const secureKey = freshKey();
    const secure = await registerResponse(secureApp, secureKey);
    expect(secure.statusCode).toBe(200);
    const secureCookie = cookieHeader(secure);
    expect(secureCookie).toContain("Secure");
    expect(secureCookie).toContain("HttpOnly");

    const recovery = await secureApp.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: { key: secureKey },
    });
    expect(recovery.statusCode).toBe(200);
    expect(cookieHeader(recovery)).toContain("Secure");

    const cleared = await secureApp.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: { cookie: secureCookie.split(";")[0]! },
    });
    expect(cleared.statusCode).toBe(200);
    const clearCookie = cookieHeader(cleared);
    expect(clearCookie).toContain("rogueish_session=;");
    expect(clearCookie).toContain("Max-Age=0");
    expect(clearCookie).toContain("Secure");
    expect(clearCookie).toContain("HttpOnly");

    const plainCleared = await plainApp.inject({
      method: "DELETE",
      url: "/v1/player",
      headers: { cookie: plainCookie.split(";")[0]! },
    });
    expect(plainCleared.statusCode).toBe(200);
    expect(cookieHeader(plainCleared)).not.toContain("Secure");
  });

  it("treats a malformed percent-encoded session cookie as unauthenticated", async () => {
    const app = testApp();
    const response = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: { cookie: "rogueish_session=%E0%A4%A" },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ code: "unauthenticated" });
  });

  it("uses Secure cookies by default in production mode", async () => {
    const app = testApp({ production: true, publicOrigin: "https://game.example" });
    const response = await registerResponse(app, freshKey(), { origin: "https://game.example" });
    expect(response.statusCode).toBe(200);
    expect(cookieHeader(response)).toContain("Secure");
  });

  it("does not allow secure cookies to be disabled in production mode", () => {
    expect(() =>
      buildApp({
        dbPath: ":memory:",
        production: true,
        publicOrigin: "https://game.example",
        secureCookies: false,
      }),
    ).toThrow(/secure cookies/i);
  });
});

describe("mutating request origin checks", () => {
  const mutatingRoutes = [
    ["POST", "/v1/players"],
    ["POST", "/v1/sessions"],
    ["POST", "/v1/games"],
    ["PUT", "/v1/games/some-slot"],
    ["DELETE", "/v1/games/some-slot"],
    ["POST", "/v1/games/some-slot/lease"],
    ["POST", "/v1/games/some-slot/switch"],
    ["DELETE", "/v1/player"],
    ["POST", "/v1/unknown"],
  ] as const;

  it("rejects foreign origins on every mutating v1 route with a clear 403", async () => {
    const app = testApp();

    for (const [method, url] of mutatingRoutes) {
      const response = await app.inject({
        method,
        url,
        headers: { origin: "https://evil.example" },
      });
      expect(response.statusCode, `${method} ${url}`).toBe(403);
      expect(response.json(), `${method} ${url}`).toMatchObject({ code: "invalid_origin" });
    }
  });

  it("validates browser origins in development against loopback and the request host", async () => {
    const app = testApp();

    const evil = await registerResponse(app, freshKey(), {
      origin: "https://evil.example",
      host: "127.0.0.1:3100",
    });
    expect(evil.statusCode).toBe(403);
    expect(evil.json()).toMatchObject({ code: "invalid_origin" });

    const malformed = await registerResponse(app, freshKey(), { origin: "not a url" });
    expect(malformed.statusCode).toBe(403);

    const file = await registerResponse(app, freshKey(), { origin: "file:///tmp/game" });
    expect(file.statusCode).toBe(403);

    const nullOrigin = await registerResponse(app, freshKey(), { origin: "null" });
    expect(nullOrigin.statusCode).toBe(403);

    const shaped = await registerResponse(app, freshKey(), {
      origin: "http://localhost/game",
      host: "localhost:3100",
    });
    expect(shaped.statusCode).toBe(403);

    const loopback = await registerResponse(app, freshKey(), {
      origin: "http://localhost:5173",
      host: "127.0.0.1:3100",
    });
    expect(loopback.statusCode).toBe(200);

    const mismatched = await registerResponse(app, freshKey(), {
      origin: "http://localhost:5173",
      host: "game.example",
    });
    expect(mismatched.statusCode).toBe(403);
  });

  it("honors configured trusted origins exactly in development while still allowing missing Origin", async () => {
    const app = testApp({ trustedOrigins: ["http://localhost:5173"] });

    const missing = await registerResponse(app, freshKey());
    expect(missing.statusCode).toBe(200);

    const allowed = await registerResponse(app, freshKey(), {
      origin: "http://localhost:5173",
      host: "127.0.0.1:3100",
    });
    expect(allowed.statusCode).toBe(200);

    const otherLoopback = await registerResponse(app, freshKey(), {
      origin: "http://localhost:9999",
      host: "127.0.0.1:3100",
    });
    expect(otherLoopback.statusCode).toBe(403);

    const wrongScheme = await registerResponse(app, freshKey(), {
      origin: "https://localhost:5173",
    });
    expect(wrongScheme.statusCode).toBe(403);
  });

  it("requires a trusted origin in production, accepts only configured HTTPS origins, and rejects missing Origin", async () => {
    const app = testApp({
      production: true,
      publicOrigin: "https://game.example",
      trustedOrigins: ["https://alt.example"],
    });

    const missing = await registerResponse(app, freshKey());
    expect(missing.statusCode).toBe(403);
    expect(missing.json()).toMatchObject({ code: "invalid_origin" });

    const allowed = await registerResponse(app, freshKey(), { origin: "https://game.example" });
    expect(allowed.statusCode).toBe(200);

    const alternate = await registerResponse(app, freshKey(), { origin: "https://alt.example" });
    expect(alternate.statusCode).toBe(200);

    for (const origin of [
      "http://game.example",
      "https://game.example.evil",
      "https://sub.game.example",
      "https://game.example:444",
      "https://game.example/path",
      "null",
    ]) {
      const denied = await registerResponse(app, freshKey(), { origin });
      expect(denied.statusCode, origin).toBe(403);
    }

    const key = freshKey();
    await registerResponse(app, key, { origin: "https://game.example" });
    const deniedRecovery = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: { key },
    });
    expect(deniedRecovery.statusCode).toBe(403);
    const recovery = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      headers: { origin: "https://game.example" },
      payload: { key },
    });
    expect(recovery.statusCode).toBe(200);
  });

  it("applies production origin checks to percent-encoded API prefixes", async () => {
    const app = testApp({ production: true, publicOrigin: "https://game.example" });

    const missingOrigin = await app.inject({
      method: "POST",
      url: "/%76%31/players",
      payload: { key: freshKey() },
    });
    expect(missingOrigin.statusCode).toBe(403);
    expect(missingOrigin.json()).toMatchObject({ code: "invalid_origin" });

    const allowed = await app.inject({
      method: "POST",
      url: "/%76%31/players",
      headers: { origin: "https://game.example" },
      payload: { key: freshKey() },
    });
    expect(allowed.statusCode).toBe(200);
  });

  it("accepts trusted origins in production without a public origin", async () => {
    const app = testApp({ production: true, trustedOrigins: ["https://game.example"] });

    const missing = await registerResponse(app, freshKey());
    expect(missing.statusCode).toBe(403);

    const allowed = await registerResponse(app, freshKey(), { origin: "https://game.example" });
    expect(allowed.statusCode).toBe(200);
  });

  it("leaves reads without an Origin check", async () => {
    const app = testApp({ production: true, publicOrigin: "https://game.example" });
    const response = await registerResponse(app, freshKey(), { origin: "https://game.example" });
    const cookie = cookieHeader(response).split(";")[0]!;

    const list = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: { cookie, origin: "https://evil.example" },
    });
    expect(list.statusCode).toBe(200);
  });

  it("rejects trusting every proxy hop in production", () => {
    expect(() =>
      buildApp({
        dbPath: ":memory:",
        production: true,
        publicOrigin: "https://game.example",
        trustProxy: true,
      }),
    ).toThrow(/TRUST_PROXY|trust proxy/i);
  });

  it("requires trusted origins in production and HTTPS origins", () => {
    expect(() => buildApp({ dbPath: ":memory:", production: true })).toThrow(/trusted origin/i);
    expect(() =>
      buildApp({ dbPath: ":memory:", production: true, publicOrigin: "http://game.example" }),
    ).toThrow(/https/i);
    expect(() => buildApp({ dbPath: ":memory:", trustedOrigins: ["not an origin"] })).toThrow(
      /origin/i,
    );
    expect(() =>
      buildApp({ dbPath: ":memory:", trustedOrigins: ["https://game.example/path"] }),
    ).toThrow(/origin/i);
  });
});

describe("security headers", () => {
  it("sets baseline headers by default and HSTS when enabled or in production", async () => {
    const plain = testApp();
    const health = await plain.inject({ method: "GET", url: "/health" });
    expect(health.headers["x-content-type-options"]).toBe("nosniff");
    expect(health.headers["x-frame-options"]).toBe("DENY");
    expect(health.headers["referrer-policy"]).toBe("no-referrer");
    expect(health.headers["strict-transport-security"]).toBeUndefined();

    const enabled = testApp({ hsts: true });
    const enabledHealth = await enabled.inject({ method: "GET", url: "/health" });
    expect(enabledHealth.headers["strict-transport-security"]).toBe(
      "max-age=31536000; includeSubDomains",
    );

    const production = testApp({ production: true, publicOrigin: "https://game.example" });
    const productionHealth = await production.inject({ method: "GET", url: "/health" });
    expect(productionHealth.headers["strict-transport-security"]).toBe(
      "max-age=31536000; includeSubDomains",
    );
    const missingRoute = await production.inject({ method: "GET", url: "/v1/does-not-exist" });
    expect(missingRoute.statusCode).toBe(404);
    expect(missingRoute.headers["x-content-type-options"]).toBe("nosniff");

    const disabled = testApp({
      production: true,
      publicOrigin: "https://game.example",
      hsts: false,
    });
    const disabledHealth = await disabled.inject({ method: "GET", url: "/health" });
    expect(disabledHealth.headers["strict-transport-security"]).toBeUndefined();
  });
});

describe("rate limiting", () => {
  it("limits identity endpoints per client IP and resets after the window", async () => {
    let now = 1_000_000;
    const app = testApp({
      now: () => now,
      rateLimit: { identity: { limit: 2, windowMs: 60_000 } },
    });
    const key = freshKey();

    const first = await registerResponse(app, key);
    expect(first.statusCode).toBe(200);
    const second = await app.inject({
      method: "POST",
      url: "/v1/sessions",
      payload: { key },
    });
    expect(second.statusCode).toBe(200);

    const third = await registerResponse(app, freshKey());
    expect(third.statusCode).toBe(429);
    expect(third.json()).toMatchObject({ code: "rate_limited" });
    expect(Number(third.headers["retry-after"])).toBe(60);

    now += 60_000;
    const fourth = await registerResponse(app, freshKey());
    expect(fourth.statusCode).toBe(200);
  });

  it("limits save endpoints per player and uses client IP buckets for anonymous callers", async () => {
    const app = testApp({ rateLimit: { save: { limit: 2, windowMs: 60_000 } } });
    const first = await register(app);
    const second = await register(app);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const allowed = await app.inject({
        method: "GET",
        url: "/v1/games",
        headers: { cookie: first.cookie },
      });
      expect(allowed.statusCode).toBe(200);
    }

    const limited = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: { cookie: first.cookie },
    });
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toMatchObject({ code: "rate_limited" });
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);

    const otherPlayer = await app.inject({
      method: "GET",
      url: "/v1/games",
      headers: { cookie: second.cookie },
    });
    expect(otherPlayer.statusCode).toBe(200);

    const anonymous = await app.inject({ method: "GET", url: "/v1/games" });
    expect(anonymous.statusCode).toBe(401);
    const anonymousAgain = await app.inject({ method: "GET", url: "/v1/games" });
    expect(anonymousAgain.statusCode).toBe(401);
    const anonymousLimited = await app.inject({ method: "GET", url: "/v1/games" });
    expect(anonymousLimited.statusCode).toBe(429);

    const mutationPlayer = await register(app);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const invalid = await app.inject({
        method: "POST",
        url: "/v1/games",
        headers: { cookie: mutationPlayer.cookie },
        payload: { label: "No snapshot" },
      });
      expect(invalid.statusCode).toBe(400);
    }
    const limitedMutation = await app.inject({
      method: "POST",
      url: "/v1/games",
      headers: { cookie: mutationPlayer.cookie },
      payload: { label: "No snapshot" },
    });
    expect(limitedMutation.statusCode).toBe(429);
  });

  it("uses forwarded addresses for rate limits only when a trusted proxy is configured", async () => {
    const untrusted = testApp({
      rateLimit: { identity: { limit: 1, windowMs: 60_000 } },
    });
    const untrustedFirst = await registerResponse(untrusted, freshKey(), {
      "x-forwarded-for": "203.0.113.1",
    });
    expect(untrustedFirst.statusCode).toBe(200);
    const untrustedSecond = await registerResponse(untrusted, freshKey(), {
      "x-forwarded-for": "203.0.113.2",
    });
    expect(untrustedSecond.statusCode).toBe(429);

    const trusted = testApp({
      trustProxy: "127.0.0.1",
      rateLimit: { identity: { limit: 1, windowMs: 60_000 } },
    });
    const trustedFirst = await registerResponse(trusted, freshKey(), {
      "x-forwarded-for": "203.0.113.1",
    });
    expect(trustedFirst.statusCode).toBe(200);
    const trustedSame = await registerResponse(trusted, freshKey(), {
      "x-forwarded-for": "203.0.113.1",
    });
    expect(trustedSame.statusCode).toBe(429);
    const trustedDifferent = await registerResponse(trusted, freshKey(), {
      "x-forwarded-for": "203.0.113.2",
    });
    expect(trustedDifferent.statusCode).toBe(200);
  });
});

describe("FixedWindowRateLimiter", () => {
  it("expires windows and reports retry delays", () => {
    let now = 0;
    const limiter = new FixedWindowRateLimiter(2, 1000, 10, () => now);
    expect(limiter.consume("a")).toEqual({ allowed: true, retryAfterSeconds: 0 });
    expect(limiter.consume("a").allowed).toBe(true);

    const denied = limiter.consume("a");
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSeconds).toBe(1);

    now = 999;
    expect(limiter.consume("a").allowed).toBe(false);

    now = 1000;
    expect(limiter.consume("a").allowed).toBe(true);
  });

  it("bounds the number of tracked keys and sweeps expired windows", () => {
    let now = 0;
    const limiter = new FixedWindowRateLimiter(1, 1000, 2, () => now);
    limiter.consume("a");
    limiter.consume("b");
    expect(limiter.size).toBe(2);

    limiter.consume("c");
    expect(limiter.size).toBe(2);
    expect(limiter.consume("a").allowed).toBe(true);
    expect(limiter.size).toBe(2);

    now = 1001;
    limiter.consume("d");
    expect(limiter.size).toBeLessThanOrEqual(2);
  });

  it("validates constructor arguments", () => {
    expect(() => new FixedWindowRateLimiter(0, 1000, 1, () => 0)).toThrow();
    expect(() => new FixedWindowRateLimiter(1, 0, 1, () => 0)).toThrow();
    expect(() => new FixedWindowRateLimiter(1, 1000, 0, () => 0)).toThrow();
  });
});

describe("readSecurityEnv", () => {
  it("defaults to non-production with no overrides", () => {
    expect(readSecurityEnv({})).toEqual({ production: false });
  });

  it("parses production security environment variables", () => {
    expect(
      readSecurityEnv({
        ROGUEISH_PRODUCTION: "true",
        ROGUEISH_PUBLIC_ORIGIN: "https://game.example/",
        ROGUEISH_TRUSTED_ORIGINS: "https://alt.example, https://other.example",
        ROGUEISH_HSTS: "true",
        ROGUEISH_TRUST_PROXY: "127.0.0.1, 10.0.0.0/8",
        ROGUEISH_RATE_LIMIT_IDENTITY_MAX: "10",
        ROGUEISH_RATE_LIMIT_SAVE_MAX: "20",
        ROGUEISH_RATE_LIMIT_WINDOW_MS: "30000",
        ROGUEISH_RATE_LIMIT_MAX_ENTRIES: "100",
      }),
    ).toEqual({
      production: true,
      publicOrigin: "https://game.example",
      trustedOrigins: ["https://alt.example", "https://other.example"],
      hsts: true,
      trustProxy: ["127.0.0.1", "10.0.0.0/8"],
      rateLimit: {
        identity: { limit: 10, windowMs: 30000 },
        save: { limit: 20, windowMs: 30000 },
        maxEntries: 100,
      },
    });
  });

  it("parses boolean and trust proxy overrides", () => {
    expect(
      readSecurityEnv({
        ROGUEISH_SECURE_COOKIES: "true",
        ROGUEISH_HSTS: "false",
        ROGUEISH_TRUST_PROXY: "true",
      }),
    ).toEqual({
      production: false,
      secureCookies: true,
      hsts: false,
      trustProxy: true,
    });

    expect(readSecurityEnv({ ROGUEISH_TRUST_PROXY: "127.0.0.1" })).toMatchObject({
      trustProxy: "127.0.0.1",
    });
    expect(readSecurityEnv({ ROGUEISH_TRUST_PROXY: "false" })).toMatchObject({
      trustProxy: false,
    });
  });

  it("rejects malformed security environment values", () => {
    expect(() => readSecurityEnv({ ROGUEISH_PRODUCTION: "sometimes" })).toThrow(
      /ROGUEISH_PRODUCTION/,
    );
    expect(() => readSecurityEnv({ ROGUEISH_RATE_LIMIT_IDENTITY_MAX: "0" })).toThrow(
      /ROGUEISH_RATE_LIMIT_IDENTITY_MAX/,
    );
    expect(() => readSecurityEnv({ ROGUEISH_RATE_LIMIT_WINDOW_MS: "1.5" })).toThrow(
      /ROGUEISH_RATE_LIMIT_WINDOW_MS/,
    );
    expect(() => readSecurityEnv({ ROGUEISH_TRUST_PROXY: "2" })).toThrow(/ROGUEISH_TRUST_PROXY/);
    expect(() => readSecurityEnv({ ROGUEISH_TRUST_PROXY: "," })).toThrow(/ROGUEISH_TRUST_PROXY/);
    expect(() => readSecurityEnv({ ROGUEISH_PUBLIC_ORIGIN: "not an origin" })).toThrow(
      /ROGUEISH_PUBLIC_ORIGIN/,
    );
  });

  it("rejects an environment trustProxy=true request in production", () => {
    expect(() =>
      buildApp({
        ...readSecurityEnv({
          ROGUEISH_PRODUCTION: "true",
          ROGUEISH_PUBLIC_ORIGIN: "https://game.example",
          ROGUEISH_TRUST_PROXY: "true",
        }),
        dbPath: ":memory:",
      }),
    ).toThrow(/TRUST_PROXY=true is not allowed in production/);
  });

  it("builds a production app from the environment", async () => {
    const app = buildApp({
      ...readSecurityEnv({
        ROGUEISH_PRODUCTION: "true",
        ROGUEISH_PUBLIC_ORIGIN: "https://game.example",
        ROGUEISH_RATE_LIMIT_IDENTITY_MAX: "1",
      }),
      dbPath: tempDatabase(),
    });
    cleanups.push(() => app.close());

    const response = await registerResponse(app, freshKey(), { origin: "https://game.example" });
    expect(response.statusCode).toBe(200);
    expect(cookieHeader(response)).toContain("Secure");
    expect(response.headers["strict-transport-security"]).toBe(
      "max-age=31536000; includeSubDomains",
    );

    const limited = await registerResponse(app, freshKey(), { origin: "https://game.example" });
    expect(limited.statusCode).toBe(429);
  });
});
