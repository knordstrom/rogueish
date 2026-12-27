import { buildApp } from "./app.js";
import { readDeploymentConfig, readTlsCredentials } from "./config.js";
import type { TlsCredentials } from "./config.js";

let app: ReturnType<typeof buildApp> | undefined;
let shuttingDown = false;

function optionalNumber(name: string): number | undefined {
  const raw = process.env[name];

  if (raw === undefined || raw.length === 0) {
    return undefined;
  }

  const value = Number(raw);

  if (!Number.isFinite(value) || value < 1) {
    throw new Error(`${name} must be a positive number.`);
  }

  return value;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function hostForUrl(host: string): string {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  console.log(`[rogueish] ${signal} received, shutting down`);

  try {
    await app?.close();
    console.log("[rogueish] shutdown complete");
    process.exitCode = 0;
  } catch (error) {
    console.error(`[rogueish] shutdown failed: ${errorMessage(error)}`);
    process.exitCode = 1;
  }
}

async function main(): Promise<void> {
  const { server: config, security } = readDeploymentConfig();
  const tls: TlsCredentials | undefined = config.tls ? readTlsCredentials(config.tls) : undefined;
  const maxSlots = optionalNumber("ROGUEISH_MAX_SLOTS");
  const maxSnapshotBytes = optionalNumber("ROGUEISH_MAX_SNAPSHOT_BYTES");
  const maxTotalBytes = optionalNumber("ROGUEISH_MAX_TOTAL_BYTES");
  const leaseTtlMs = optionalNumber("ROGUEISH_LEASE_TTL_MS");

  app = buildApp({
    ...security,
    dbPath: config.dbPath,
    ...(config.staticDir === undefined ? {} : { staticDir: config.staticDir }),
    ...(tls === undefined ? {} : { https: tls }),
    ...(maxSlots === undefined ? {} : { maxSlots }),
    ...(maxSnapshotBytes === undefined ? {} : { maxSnapshotBytes }),
    ...(maxTotalBytes === undefined ? {} : { maxTotalBytes }),
    ...(leaseTtlMs === undefined ? {} : { leaseTtlMs }),
  });

  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ host: config.host, port: config.port });

  const address = app.server.address();
  const port = typeof address === "object" && address !== null ? address.port : config.port;
  const scheme = tls === undefined ? "http" : "https";

  console.log(`[rogueish] listening on ${scheme}://${hostForUrl(config.host)}:${port}`);
  console.log(
    config.staticDir === undefined
      ? "[rogueish] serving API only (run pnpm build:all or set ROGUEISH_STATIC_DIR to serve the client)"
      : `[rogueish] serving client from ${config.staticDir}`,
  );
  console.log(`[rogueish] database ${config.dbPath}`);
  console.log(
    tls === undefined
      ? "[rogueish] tls disabled; set ROGUEISH_TLS_CERT and ROGUEISH_TLS_KEY for HTTPS"
      : `[rogueish] tls enabled with certificate ${config.tls?.certPath}`,
  );
  console.log(
    security.production === true
      ? "[rogueish] production security mode enabled"
      : "[rogueish] development security mode (ROGUEISH_PRODUCTION is not true)",
  );
}

try {
  await main();
} catch (error) {
  console.error(`[rogueish] startup failed: ${errorMessage(error)}`);

  if (app) {
    try {
      await app.close();
    } catch (closeError) {
      console.error(`[rogueish] cleanup failed: ${errorMessage(closeError)}`);
    }
  }

  process.exitCode = 1;
}
