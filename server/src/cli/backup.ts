import { parseArgs } from "node:util";
import { MaintenanceError, backupDatabase } from "../db/backup.js";

const USAGE = `Usage: node dist/cli/backup.js --out <backup.sqlite> [--db <database.sqlite>]

Takes a consistent online backup with SQLite VACUUM INTO. The source database may be live.
The backup destination must not already exist.

Options:
  --db <path>   Source database (default: ROGUEISH_DB_PATH or data/rogueish.sqlite)
  --out <path>  Backup file to create (required)
  --help        Show this help`;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function main(): void {
  const { values } = parseArgs({
    options: {
      db: { type: "string" },
      out: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });

  if (values.help) {
    console.log(USAGE);
    return;
  }

  if (!values.out) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }

  const result = backupDatabase({
    sourcePath: values.db ?? process.env.ROGUEISH_DB_PATH ?? "data/rogueish.sqlite",
    destinationPath: values.out,
  });
  console.log(JSON.stringify(result, null, 2));
}

try {
  main();
} catch (error) {
  const code = error instanceof MaintenanceError ? ` (${error.code})` : "";
  console.error(`[rogueish] backup failed${code}: ${errorMessage(error)}`);
  process.exitCode = 1;
}
