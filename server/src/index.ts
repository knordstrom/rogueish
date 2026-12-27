import { buildApp } from "./app.js";
import { readSecurityEnv } from "./security.js";

const host = process.env.HOST ?? "127.0.0.1";
const port = Number(process.env.PORT ?? "3000");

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

const maxSlots = optionalNumber("ROGUEISH_MAX_SLOTS");
const maxSnapshotBytes = optionalNumber("ROGUEISH_MAX_SNAPSHOT_BYTES");
const maxTotalBytes = optionalNumber("ROGUEISH_MAX_TOTAL_BYTES");
const leaseTtlMs = optionalNumber("ROGUEISH_LEASE_TTL_MS");

const app = buildApp({
  ...readSecurityEnv(),
  dbPath: process.env.ROGUEISH_DB_PATH,
  ...(maxSlots === undefined ? {} : { maxSlots }),
  ...(maxSnapshotBytes === undefined ? {} : { maxSnapshotBytes }),
  ...(maxTotalBytes === undefined ? {} : { maxTotalBytes }),
  ...(leaseTtlMs === undefined ? {} : { leaseTtlMs }),
});

try {
  await app.listen({ host, port });
  app.log.info(`@rogueish/server listening on http://${host}:${port}`);
} catch (error) {
  app.log.error(error);
  process.exitCode = 1;
}
