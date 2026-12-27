import { parseArgs } from "node:util";
import { MaintenanceError, restoreDatabase } from "../db/backup.js";

const USAGE = `Usage: node dist/cli/restore.js --backup <backup.sqlite> --yes [--db <database.sqlite>]

Replaces the live database with a verified backup. Stop the server first and let it close
cleanly: the restore refuses while WAL, SHM, or journal files exist beside the target.

Options:
  --backup <path>     Backup to restore (required)
  --db <path>         Live database (default: ROGUEISH_DB_PATH or data/rogueish.sqlite)
  --yes               Explicitly confirm replacing the live database (required)
  --no-safety-copy    Skip the automatic pre-restore copy of the current database
  --help              Show this help`;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function main(): void {
  const { values } = parseArgs({
    options: {
      backup: { type: "string" },
      db: { type: "string" },
      yes: { type: "boolean" },
      "no-safety-copy": { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });

  if (values.help) {
    console.log(USAGE);
    return;
  }

  if (!values.backup) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }

  const result = restoreDatabase({
    backupPath: values.backup,
    databasePath: values.db ?? process.env.ROGUEISH_DB_PATH ?? "data/rogueish.sqlite",
    confirm: values.yes === true,
    ...(values["no-safety-copy"] ? { safetyCopy: false } : {}),
  });
  console.log(JSON.stringify(result, null, 2));
}

try {
  main();
} catch (error) {
  const code = error instanceof MaintenanceError ? ` (${error.code})` : "";
  console.error(`[rogueish] restore failed${code}: ${errorMessage(error)}`);
  process.exitCode = 1;
}
