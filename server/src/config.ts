import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { createSecureContext } from "node:tls";
import { fileURLToPath } from "node:url";
import { readSecurityEnv, resolveSecurityOptions } from "./security.js";
import type { ResolvedSecurity, SecurityOptions } from "./security.js";

export const DEFAULT_HOST = "127.0.0.1";
export const DEFAULT_PORT = 3000;
export const DEFAULT_DATABASE_PATH = "data/rogueish.sqlite";
export const DEFAULT_STATIC_DIRECTORY = fileURLToPath(new URL("../../dist", import.meta.url));

export interface ServerTlsPaths {
  certPath: string;
  keyPath: string;
}

export interface ServerConfig {
  host: string;
  port: number;
  dbPath: string;
  staticDir: string | undefined;
  tls: ServerTlsPaths | undefined;
}

export interface ServerConfigOptions {
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  defaultStaticDirectory?: string;
}

export interface TlsCredentials {
  key: Buffer;
  cert: Buffer;
}

export interface DeploymentConfig {
  server: ServerConfig;
  security: SecurityOptions;
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isLoopbackHost(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  return LOOPBACK_HOSTS.has(normalized) || /^127(?:\.\d{1,3}){3}$/.test(normalized);
}

/**
 * Refuses public or ambiguous deployment configurations. Local HTTP stays loopback-only unless
 * production mode is enabled, and production mode either serves TLS directly or sits behind an
 * explicitly trusted TLS-terminating proxy on a loopback listener.
 */
export function assertSafeDeployment(
  config: Pick<ServerConfig, "host" | "tls">,
  security: Pick<ResolvedSecurity, "production" | "trustProxy">,
): void {
  const loopback = isLoopbackHost(config.host);

  if (config.tls !== undefined && !security.production) {
    throw new Error(
      "TLS requires ROGUEISH_PRODUCTION=true. Set ROGUEISH_PRODUCTION=true and ROGUEISH_PUBLIC_ORIGIN (or ROGUEISH_TRUSTED_ORIGINS).",
    );
  }

  if (!security.production) {
    if (!loopback) {
      throw new Error(
        `Refusing to bind HOST=${config.host} without ROGUEISH_PRODUCTION=true. Use a loopback address for local development or enable production mode.`,
      );
    }

    return;
  }

  if (config.tls !== undefined) {
    return;
  }

  if (security.trustProxy === false || security.trustProxy === undefined) {
    throw new Error(
      "Production mode requires HTTPS. Set ROGUEISH_TLS_CERT and ROGUEISH_TLS_KEY, or place the server behind a TLS-terminating proxy and set ROGUEISH_TRUST_PROXY to the proxy address or CIDR.",
    );
  }

  if (!loopback) {
    throw new Error(
      `A production server without its own TLS listener must bind a loopback HOST and sit behind a trusted TLS-terminating proxy; got HOST=${config.host}.`,
    );
  }
}

function readPort(value: string | undefined): number {
  const raw = nonEmpty(value);

  if (raw === undefined) {
    return DEFAULT_PORT;
  }

  if (!/^\d+$/.test(raw)) {
    throw new Error("PORT must be an integer between 0 and 65535.");
  }

  const port = Number(raw);

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error("PORT must be an integer between 0 and 65535.");
  }

  return port;
}

function hasClientBuild(directory: string): boolean {
  try {
    return statSync(join(directory, "index.html")).isFile();
  } catch {
    return false;
  }
}

function readStaticDirectory(
  env: NodeJS.ProcessEnv,
  cwd: string,
  defaultStaticDirectory: string,
): string | undefined {
  const configured = nonEmpty(env.ROGUEISH_STATIC_DIR);

  if (configured !== undefined) {
    const directory = resolve(cwd, configured);

    if (!hasClientBuild(directory)) {
      throw new Error(
        `ROGUEISH_STATIC_DIR must point to a built client directory containing index.html: ${directory}`,
      );
    }

    return directory;
  }

  const directory = resolve(defaultStaticDirectory);
  return hasClientBuild(directory) ? directory : undefined;
}

function assertReadableFile(path: string, name: string): void {
  let isFile: boolean;

  try {
    isFile = statSync(path).isFile();
  } catch {
    throw new Error(`${name} must point to an existing file: ${path}`);
  }

  if (!isFile) {
    throw new Error(`${name} must point to a file: ${path}`);
  }
}

function readTlsPaths(env: NodeJS.ProcessEnv, cwd: string): ServerTlsPaths | undefined {
  const cert = nonEmpty(env.ROGUEISH_TLS_CERT);
  const key = nonEmpty(env.ROGUEISH_TLS_KEY);

  if (cert === undefined && key === undefined) {
    return undefined;
  }

  if (cert === undefined || key === undefined) {
    throw new Error("Set both ROGUEISH_TLS_CERT and ROGUEISH_TLS_KEY, or neither for HTTP.");
  }

  const certPath = resolve(cwd, cert);
  const keyPath = resolve(cwd, key);
  assertReadableFile(certPath, "ROGUEISH_TLS_CERT");
  assertReadableFile(keyPath, "ROGUEISH_TLS_KEY");
  return { certPath, keyPath };
}

/**
 * Reads the server's production state from the environment. Plain HTTP is the default so
 * local tests and the development server need no certificate material.
 */
export function readServerConfig(options: ServerConfigOptions = {}): ServerConfig {
  const env = options.env ?? process.env;
  const cwd = options.cwd ?? process.cwd();
  const defaultStaticDirectory = options.defaultStaticDirectory ?? DEFAULT_STATIC_DIRECTORY;
  const configuredDbPath = nonEmpty(env.ROGUEISH_DB_PATH);
  const dbPath =
    configuredDbPath === ":memory:"
      ? ":memory:"
      : resolve(cwd, configuredDbPath ?? DEFAULT_DATABASE_PATH);

  return {
    host: nonEmpty(env.HOST) ?? DEFAULT_HOST,
    port: readPort(env.PORT),
    dbPath,
    staticDir: readStaticDirectory(env, cwd, defaultStaticDirectory),
    tls: readTlsPaths(env, cwd),
  };
}

/**
 * Reads the deployment configuration and applies the fail-closed deployment policy. The returned
 * security options are passed to buildApp by the entrypoint.
 */
export function readDeploymentConfig(options: ServerConfigOptions = {}): DeploymentConfig {
  const env = options.env ?? process.env;
  const server = readServerConfig({ ...options, env });
  const security = readSecurityEnv(env);
  assertSafeDeployment(server, resolveSecurityOptions(security));
  return { server, security };
}

/**
 * Loads certificate material only at startup and validates it with Node's TLS stack so a bad
 * pair fails with a clear message instead of a handshake error later.
 */
export function readTlsCredentials(paths: ServerTlsPaths): TlsCredentials {
  let key: Buffer;
  let cert: Buffer;

  try {
    key = readFileSync(paths.keyPath);
    cert = readFileSync(paths.certPath);
  } catch (error) {
    throw new Error(`Could not read the TLS certificate or key: ${errorMessage(error)}`, {
      cause: error,
    });
  }

  if (key.length === 0 || cert.length === 0) {
    throw new Error("The TLS certificate and key must not be empty.");
  }

  try {
    createSecureContext({ key, cert });
  } catch (error) {
    throw new Error(`The TLS certificate or key could not be loaded: ${errorMessage(error)}`, {
      cause: error,
    });
  }

  return { key, cert };
}
