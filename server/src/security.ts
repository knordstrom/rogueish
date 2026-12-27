import type { FastifyServerOptions } from "fastify";

export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
export const DEFAULT_IDENTITY_RATE_LIMIT = 300;
export const DEFAULT_SAVE_RATE_LIMIT = 600;
export const DEFAULT_RATE_LIMIT_MAX_ENTRIES = 10_000;
export const HSTS_HEADER_VALUE = "max-age=31536000; includeSubDomains";

export interface RateLimitRuleOptions {
  /** Requests allowed per window for one key. */
  limit?: number;
  /** Length of the fixed window in milliseconds. */
  windowMs?: number;
}

export interface RateLimitOptions {
  /** Limits for /v1/players and /v1/sessions, keyed by client IP. */
  identity?: RateLimitRuleOptions;
  /** Limits for the save endpoints, keyed by player (or client IP when unauthenticated). */
  save?: RateLimitRuleOptions;
  /** Maximum number of keys each limiter tracks before evicting the least recently used. */
  maxEntries?: number;
}

export interface SecurityOptions {
  /**
   * Explicit production mode. Production requires HTTPS trusted origins, marks cookies Secure
   * by default, enables HSTS by default, and rejects mutating requests with no Origin header.
   */
  production?: boolean;
  /** Adds Secure to the session cookie and to the clearing cookie. Defaults to production. */
  secureCookies?: boolean;
  /** Canonical public origin, for example https://game.example. */
  publicOrigin?: string;
  /** Additional exact origins accepted for browser mutations. */
  trustedOrigins?: readonly string[];
  /** Adds Strict-Transport-Security. Defaults to production. */
  hsts?: boolean;
  /** Fastify's trustProxy setting, used for client IPs in rate limiting. Defaults to false. */
  trustProxy?: FastifyServerOptions["trustProxy"];
  rateLimit?: RateLimitOptions;
}

export interface ResolvedRateLimitRule {
  limit: number;
  windowMs: number;
}

export interface ResolvedSecurity {
  production: boolean;
  secureCookies: boolean;
  hsts: boolean;
  trustedOrigins: readonly string[];
  trustProxy: FastifyServerOptions["trustProxy"];
  rateLimit: {
    identity: ResolvedRateLimitRule;
    save: ResolvedRateLimitRule;
    maxEntries: number;
  };
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

function positiveInteger(value: number, name: string): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer.`);
  }

  return value;
}

function parseOrigin(value: string, name: string): URL {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be an http(s) origin such as https://game.example.`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`${name} must use http or https: ${value}`);
  }

  if (url.username.length > 0 || url.password.length > 0) {
    throw new Error(`${name} must not include credentials: ${value}`);
  }

  if (url.pathname !== "/" || url.search.length > 0 || url.hash.length > 0) {
    throw new Error(`${name} must be an origin without a path, query, or fragment: ${value}`);
  }

  return url;
}

function normalizeOrigin(value: string, name: string): string {
  return parseOrigin(value, name).origin;
}

function hostnameFromHost(host: string): string | null {
  try {
    return new URL(`http://${host}`).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Checks a browser Origin header. In production an Origin is mandatory and must be one of the
 * configured origins. In development/testing an Origin is optional, and when no trusted origins
 * are configured it is compared with the request host (loopback hostnames may talk to each other,
 * which keeps the Vite proxy working).
 */
export function isTrustedOrigin(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  security: Pick<ResolvedSecurity, "production" | "trustedOrigins">,
): boolean {
  if (originHeader === undefined) {
    return !security.production;
  }

  let origin: URL;

  try {
    origin = parseOrigin(originHeader, "Origin");
  } catch {
    return false;
  }

  if (security.trustedOrigins.length > 0) {
    return security.trustedOrigins.includes(origin.origin);
  }

  const requestHostname = typeof hostHeader === "string" ? hostnameFromHost(hostHeader) : null;

  if (!requestHostname) {
    return false;
  }

  const originHostname = origin.hostname.toLowerCase();

  return (
    originHostname === requestHostname ||
    (LOOPBACK_HOSTNAMES.has(originHostname) && LOOPBACK_HOSTNAMES.has(requestHostname))
  );
}

export function resolveSecurityOptions(options: SecurityOptions = {}): ResolvedSecurity {
  const production = options.production ?? false;
  const origins = new Set<string>();

  if (options.publicOrigin !== undefined) {
    origins.add(normalizeOrigin(options.publicOrigin, "publicOrigin"));
  }

  for (const origin of options.trustedOrigins ?? []) {
    origins.add(normalizeOrigin(origin, "trustedOrigins"));
  }

  if (production) {
    if (origins.size === 0) {
      throw new Error(
        "Production mode requires a trusted origin (publicOrigin or trustedOrigins) so browser requests can be checked.",
      );
    }

    for (const origin of origins) {
      if (!origin.startsWith("https://")) {
        throw new Error(`Production mode requires https origins; got ${origin}.`);
      }
    }
  }

  const secureCookies = options.secureCookies ?? production;

  if (production && !secureCookies) {
    throw new Error("secure cookies cannot be disabled in production mode.");
  }

  if (production && (options.trustProxy === true || options.trustProxy === "true")) {
    throw new Error(
      "ROGUEISH_TRUST_PROXY=true is not allowed in production mode; list trusted proxy addresses or CIDRs explicitly.",
    );
  }

  const rateLimit = options.rateLimit ?? {};
  const identity = {
    limit: positiveInteger(
      rateLimit.identity?.limit ?? DEFAULT_IDENTITY_RATE_LIMIT,
      "rateLimit.identity.limit",
    ),
    windowMs: positiveInteger(
      rateLimit.identity?.windowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS,
      "rateLimit.identity.windowMs",
    ),
  };
  const save = {
    limit: positiveInteger(
      rateLimit.save?.limit ?? DEFAULT_SAVE_RATE_LIMIT,
      "rateLimit.save.limit",
    ),
    windowMs: positiveInteger(
      rateLimit.save?.windowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS,
      "rateLimit.save.windowMs",
    ),
  };
  const maxEntries = positiveInteger(
    rateLimit.maxEntries ?? DEFAULT_RATE_LIMIT_MAX_ENTRIES,
    "rateLimit.maxEntries",
  );

  return {
    production,
    secureCookies,
    hsts: options.hsts ?? production,
    trustedOrigins: [...origins],
    trustProxy: options.trustProxy ?? false,
    rateLimit: { identity, save, maxEntries },
  };
}

/**
 * A fixed-window in-memory limiter. Buckets are swept lazily and the map is capped at
 * maxEntries, evicting the least recently used key first, so a flood of unique keys cannot grow
 * memory without bound.
 */
export class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly maxEntries: number;
  private readonly now: () => number;
  private readonly sweepIntervalMs: number;
  private nextSweepAt = 0;

  constructor(limit: number, windowMs: number, maxEntries: number, now: () => number) {
    this.limit = positiveInteger(limit, "Rate limiter limit");
    this.windowMs = positiveInteger(windowMs, "Rate limiter windowMs");
    this.maxEntries = positiveInteger(maxEntries, "Rate limiter maxEntries");
    this.now = now;
    this.sweepIntervalMs = Math.min(this.windowMs, 60_000);
  }

  get size(): number {
    return this.buckets.size;
  }

  consume(key: string): RateLimitDecision {
    const now = this.now();
    this.sweepIfDue(now);

    let bucket = this.buckets.get(key);

    if (bucket && bucket.resetAt <= now) {
      this.buckets.delete(key);
      bucket = undefined;
    }

    if (!bucket) {
      while (this.buckets.size >= this.maxEntries) {
        let removed = false;

        for (const [existingKey, existing] of this.buckets) {
          if (existing.resetAt <= now) {
            this.buckets.delete(existingKey);
            removed = true;
          }
        }

        if (removed) {
          continue;
        }

        const oldest = this.buckets.keys().next().value;

        if (oldest === undefined) {
          break;
        }

        this.buckets.delete(oldest);
      }

      bucket = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
    } else {
      // Refresh insertion order so the least recently used keys are evicted first.
      this.buckets.delete(key);
      this.buckets.set(key, bucket);
    }

    if (bucket.count >= this.limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    }

    bucket.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }

  private sweepIfDue(now: number): void {
    if (now < this.nextSweepAt) {
      return;
    }

    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }

    this.nextSweepAt = now + this.sweepIntervalMs;
  }
}

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function readBooleanEnv(env: NodeJS.ProcessEnv, name: string): boolean | undefined {
  const raw = nonEmpty(env[name]);

  if (raw === undefined) {
    return undefined;
  }

  const value = raw.toLowerCase();

  if (value === "true" || value === "1") {
    return true;
  }

  if (value === "false" || value === "0") {
    return false;
  }

  throw new Error(`${name} must be true or false.`);
}

function readPositiveIntegerEnv(env: NodeJS.ProcessEnv, name: string): number | undefined {
  const raw = nonEmpty(env[name]);

  if (raw === undefined) {
    return undefined;
  }

  if (!/^\d+$/.test(raw)) {
    throw new Error(`${name} must be a positive integer.`);
  }

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer.`);
  }

  return value;
}

function readTrustProxyEnv(env: NodeJS.ProcessEnv): FastifyServerOptions["trustProxy"] | undefined {
  const raw = nonEmpty(env.ROGUEISH_TRUST_PROXY);

  if (raw === undefined) {
    return undefined;
  }

  const value = raw.toLowerCase();

  if (value === "true" || value === "1") {
    return true;
  }

  if (value === "false" || value === "0") {
    return false;
  }

  if (/^\d+$/.test(raw)) {
    throw new Error(
      "ROGUEISH_TRUST_PROXY must be true, false, or a comma-separated list of trusted proxy addresses or CIDRs.",
    );
  }

  const proxies = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  if (proxies.length === 0) {
    throw new Error(
      "ROGUEISH_TRUST_PROXY must be true, false, or a comma-separated list of trusted proxy addresses or CIDRs.",
    );
  }

  return proxies.length === 1 ? proxies[0]! : proxies;
}

function readRateLimitEnv(env: NodeJS.ProcessEnv): RateLimitOptions | undefined {
  const windowMs = readPositiveIntegerEnv(env, "ROGUEISH_RATE_LIMIT_WINDOW_MS");
  const identityLimit = readPositiveIntegerEnv(env, "ROGUEISH_RATE_LIMIT_IDENTITY_MAX");
  const saveLimit = readPositiveIntegerEnv(env, "ROGUEISH_RATE_LIMIT_SAVE_MAX");
  const maxEntries = readPositiveIntegerEnv(env, "ROGUEISH_RATE_LIMIT_MAX_ENTRIES");

  const identity: RateLimitRuleOptions = {
    ...(identityLimit === undefined ? {} : { limit: identityLimit }),
    ...(windowMs === undefined ? {} : { windowMs }),
  };
  const save: RateLimitRuleOptions = {
    ...(saveLimit === undefined ? {} : { limit: saveLimit }),
    ...(windowMs === undefined ? {} : { windowMs }),
  };
  const hasRule = (rule: RateLimitRuleOptions): boolean => Object.keys(rule).length > 0;

  if (!hasRule(identity) && !hasRule(save) && maxEntries === undefined) {
    return undefined;
  }

  return {
    ...(hasRule(identity) ? { identity } : {}),
    ...(hasRule(save) ? { save } : {}),
    ...(maxEntries === undefined ? {} : { maxEntries }),
  };
}

/**
 * Reads the server's security settings from the environment. This only parses and validates
 * individual values; cross-field production rules are enforced by resolveSecurityOptions/buildApp.
 */
export function readSecurityEnv(env: NodeJS.ProcessEnv = process.env): SecurityOptions {
  const production = readBooleanEnv(env, "ROGUEISH_PRODUCTION") ?? false;
  const secureCookies = readBooleanEnv(env, "ROGUEISH_SECURE_COOKIES");
  const hsts = readBooleanEnv(env, "ROGUEISH_HSTS");
  const publicOriginRaw = nonEmpty(env.ROGUEISH_PUBLIC_ORIGIN);
  const publicOrigin =
    publicOriginRaw === undefined
      ? undefined
      : normalizeOrigin(publicOriginRaw, "ROGUEISH_PUBLIC_ORIGIN");

  const trustedOriginsRaw = env.ROGUEISH_TRUSTED_ORIGINS;
  let trustedOrigins: string[] | undefined;

  if (trustedOriginsRaw !== undefined) {
    const entries = trustedOriginsRaw
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0);

    if (entries.length > 0) {
      trustedOrigins = entries.map((entry) => normalizeOrigin(entry, "ROGUEISH_TRUSTED_ORIGINS"));
    }
  }

  const trustProxy = readTrustProxyEnv(env);
  const rateLimit = readRateLimitEnv(env);

  return {
    production,
    ...(secureCookies === undefined ? {} : { secureCookies }),
    ...(publicOrigin === undefined ? {} : { publicOrigin }),
    ...(trustedOrigins === undefined ? {} : { trustedOrigins }),
    ...(hsts === undefined ? {} : { hsts }),
    ...(trustProxy === undefined ? {} : { trustProxy }),
    ...(rateLimit === undefined ? {} : { rateLimit }),
  };
}
