import { randomBytes } from "node:crypto";
import {
  chmodSync,
  closeSync,
  copyFileSync,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import type { DatabaseSync as DatabaseSyncType } from "node:sqlite";

const { DatabaseSync } = process.getBuiltinModule("node:sqlite");

const GAME_TABLES = [
  "players",
  "sessions",
  "slots",
  "leases",
  "idempotency",
  "schema_migrations",
] as const;

export type MaintenanceErrorCode =
  | "BACKUP_SOURCE_MISSING"
  | "BACKUP_SOURCE_NOT_FILE"
  | "BACKUP_MEMORY_SOURCE"
  | "BACKUP_DESTINATION_EXISTS"
  | "BACKUP_FAILED"
  | "RESTORE_CONFIRMATION_REQUIRED"
  | "RESTORE_BACKUP_MISSING"
  | "RESTORE_BACKUP_INVALID"
  | "RESTORE_SAME_DATABASE"
  | "RESTORE_TARGET_UNSAFE"
  | "RESTORE_FAILED";

export class MaintenanceError extends Error {
  readonly code: MaintenanceErrorCode;

  constructor(code: MaintenanceErrorCode, message: string) {
    super(message);
    this.name = "MaintenanceError";
    this.code = code;
  }
}

export interface BackupOptions {
  sourcePath: string;
  destinationPath: string;
}

export interface BackupResult {
  sourcePath: string;
  destinationPath: string;
  bytes: number;
  createdAt: string;
}

export interface RestoreOptions {
  backupPath: string;
  databasePath: string;
  confirm: boolean;
  safetyCopy?: boolean;
}

export interface RestoreResult {
  backupPath: string;
  databasePath: string;
  bytes: number;
  safetyCopyPath: string | null;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code)
    : undefined;
}

function pathExists(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      return false;
    }

    throw error;
  }
}

function requireFile(path: string, missingCode: MaintenanceErrorCode, label: string): void {
  let isFile: boolean;

  try {
    isFile = statSync(path).isFile();
  } catch {
    throw new MaintenanceError(missingCode, `${label} does not exist: ${path}`);
  }

  if (!isFile) {
    throw new MaintenanceError(missingCode, `${label} is not a file: ${path}`);
  }
}

function integrityErrors(database: DatabaseSyncType): string[] {
  const rows = database.prepare("PRAGMA integrity_check").all() as Array<{
    integrity_check?: unknown;
  }>;
  const details = rows.map((row) => String(row.integrity_check));

  return details.length === 1 && details[0] === "ok"
    ? []
    : details.length === 0
      ? ["no integrity result"]
      : details;
}

function missingGameTables(database: DatabaseSyncType): string[] {
  const rows = database
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all() as Array<{
    name: string;
  }>;
  const present = new Set(rows.map((row) => row.name));
  return GAME_TABLES.filter((table) => !present.has(table));
}

function openReadOnly(path: string): DatabaseSyncType {
  return new DatabaseSync(path, { readOnly: true });
}

function verifyIntegrity(path: string, code: MaintenanceErrorCode, label: string): void {
  let database: DatabaseSyncType | undefined;

  try {
    database = openReadOnly(path);
    const errors = integrityErrors(database);

    if (errors.length > 0) {
      throw new MaintenanceError(
        code,
        `${label} failed SQLite integrity check: ${errors.join("; ")}`,
      );
    }
  } catch (error) {
    if (error instanceof MaintenanceError) {
      throw error;
    }

    throw new MaintenanceError(
      code,
      `${label} is not a readable SQLite database: ${errorMessage(error)}`,
    );
  } finally {
    database?.close();
  }
}

function verifyRestorableDatabase(path: string, code: MaintenanceErrorCode, label: string): void {
  let database: DatabaseSyncType | undefined;

  try {
    database = openReadOnly(path);
    const errors = integrityErrors(database);

    if (errors.length > 0) {
      throw new MaintenanceError(
        code,
        `${label} failed SQLite integrity check: ${errors.join("; ")}`,
      );
    }

    const missing = missingGameTables(database);

    if (missing.length > 0) {
      throw new MaintenanceError(code, `${label} is missing game tables: ${missing.join(", ")}`);
    }

    const migrations = database
      .prepare("SELECT COUNT(*) AS count FROM schema_migrations")
      .get() as { count: number };

    if (migrations.count < 1) {
      throw new MaintenanceError(code, `${label} has no applied schema migrations`);
    }
  } catch (error) {
    if (error instanceof MaintenanceError) {
      throw error;
    }

    throw new MaintenanceError(
      code,
      `${label} is not a readable game database: ${errorMessage(error)}`,
    );
  } finally {
    database?.close();
  }
}

function fsyncFile(path: string): void {
  const descriptor = openSync(path, "r+");

  try {
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
}

function fsyncDirectory(directory: string): void {
  let descriptor: number;

  try {
    descriptor = openSync(directory, "r");
  } catch {
    // Some platforms do not support opening a directory; the file itself is already synced.
    return;
  }

  try {
    fsyncSync(descriptor);
  } catch {
    // Directory fsync is best-effort and is not supported on every platform/file system.
  } finally {
    closeSync(descriptor);
  }
}

/**
 * Publishes a completed backup without replacing an existing file. A hard link is atomic and
 * fails with EEXIST when the destination appeared after the early existence check, closing the
 * check-then-rename race.
 */
export function publishBackupFile(temporaryPath: string, destinationPath: string): void {
  try {
    linkSync(temporaryPath, destinationPath);
  } catch (error) {
    if (errorCode(error) === "EEXIST") {
      throw new MaintenanceError(
        "BACKUP_DESTINATION_EXISTS",
        `The backup destination already exists and will not be overwritten: ${destinationPath}`,
      );
    }

    throw new MaintenanceError(
      "BACKUP_FAILED",
      `Could not publish the backup atomically at ${destinationPath}: ${errorMessage(error)}`,
    );
  }

  rmSync(temporaryPath, { force: true });
  fsyncDirectory(dirname(destinationPath));
}

function assertNoSidecars(databasePath: string): void {
  for (const suffix of ["-wal", "-shm", "-journal"]) {
    const sidecar = `${databasePath}${suffix}`;

    if (pathExists(sidecar)) {
      throw new MaintenanceError(
        "RESTORE_TARGET_UNSAFE",
        `Refusing to restore while ${sidecar} exists. Stop the server and let it close cleanly first.`,
      );
    }
  }
}

function assertSafeTarget(databasePath: string): void {
  assertNoSidecars(databasePath);

  if (!pathExists(databasePath)) {
    return;
  }

  const info = lstatSync(databasePath);

  if (info.isSymbolicLink() || !info.isFile()) {
    throw new MaintenanceError(
      "RESTORE_TARGET_UNSAFE",
      `The restore target must be a regular database file: ${databasePath}`,
    );
  }
}

function uniqueSafetyCopyPath(databasePath: string): string {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  let safetyPath = `${databasePath}.pre-restore-${timestamp}.bak`;

  while (pathExists(safetyPath)) {
    safetyPath = `${databasePath}.pre-restore-${timestamp}-${randomBytes(3).toString("hex")}.bak`;
  }

  return safetyPath;
}

/**
 * Takes a consistent online copy of a live SQLite database with VACUUM INTO, verifies the copy,
 * then publishes it under a new name. Existing destinations are never overwritten.
 */
export function backupDatabase(options: BackupOptions): BackupResult {
  if (options.sourcePath === ":memory:") {
    throw new MaintenanceError(
      "BACKUP_MEMORY_SOURCE",
      "An in-memory database cannot be backed up to a file.",
    );
  }

  const sourcePath = resolve(options.sourcePath);
  const destinationPath = resolve(options.destinationPath);
  requireFile(sourcePath, "BACKUP_SOURCE_MISSING", "The source database");

  if (pathExists(destinationPath)) {
    throw new MaintenanceError(
      "BACKUP_DESTINATION_EXISTS",
      `The backup destination already exists and will not be overwritten: ${destinationPath}`,
    );
  }

  mkdirSync(dirname(destinationPath), { recursive: true });
  const temporaryPath = `${destinationPath}.tmp-${process.pid}-${randomBytes(6).toString("hex")}`;

  try {
    let source: DatabaseSyncType | undefined;

    try {
      // Open read-write so SQLite can checkpoint and remove sidecars when this is the last
      // connection. VACUUM INTO itself only reads the source.
      source = new DatabaseSync(sourcePath);
      source.exec("PRAGMA busy_timeout = 5000;");
      source.prepare("VACUUM INTO ?").run(temporaryPath);
    } catch (error) {
      throw new MaintenanceError(
        "BACKUP_FAILED",
        `Could not back up ${sourcePath}: ${errorMessage(error)}`,
      );
    } finally {
      source?.close();
    }

    verifyIntegrity(temporaryPath, "BACKUP_FAILED", "The new backup");
    chmodSync(temporaryPath, 0o600);
    const bytes = statSync(temporaryPath).size;
    fsyncFile(temporaryPath);
    publishBackupFile(temporaryPath, destinationPath);
    return {
      sourcePath,
      destinationPath,
      bytes,
      createdAt: new Date().toISOString(),
    };
  } finally {
    rmSync(temporaryPath, { force: true });
  }
}

/**
 * Replaces a database with a verified backup. The caller must opt in with confirm=true and the
 * server must be stopped: any stale WAL/SHM/journal files cause the restore to refuse, and the
 * current database is copied aside unless safetyCopy is explicitly disabled.
 */
export function restoreDatabase(options: RestoreOptions): RestoreResult {
  const backupPath = resolve(options.backupPath);
  const databasePath = resolve(options.databasePath);

  if (!options.confirm) {
    throw new MaintenanceError(
      "RESTORE_CONFIRMATION_REQUIRED",
      "Restoring replaces the live database. Confirm explicitly with yes/--yes.",
    );
  }

  if (backupPath === databasePath) {
    throw new MaintenanceError(
      "RESTORE_SAME_DATABASE",
      "The backup and the live database must be different files.",
    );
  }

  requireFile(backupPath, "RESTORE_BACKUP_MISSING", "The backup");
  assertSafeTarget(databasePath);
  verifyRestorableDatabase(backupPath, "RESTORE_BACKUP_INVALID", "The backup");

  const targetExists = pathExists(databasePath);
  const targetMode = targetExists ? statSync(databasePath).mode & 0o777 : 0o600;
  mkdirSync(dirname(databasePath), { recursive: true });

  let safetyCopyPath: string | null = null;

  if (targetExists && options.safetyCopy !== false) {
    safetyCopyPath = uniqueSafetyCopyPath(databasePath);

    try {
      backupDatabase({ sourcePath: databasePath, destinationPath: safetyCopyPath });
    } catch (error) {
      throw new MaintenanceError(
        "RESTORE_FAILED",
        `Could not create a safety copy before restoring: ${errorMessage(error)}`,
      );
    }
  }

  const temporaryPath = `${databasePath}.restore-${process.pid}-${randomBytes(6).toString("hex")}`;

  try {
    try {
      copyFileSync(backupPath, temporaryPath);
      chmodSync(temporaryPath, targetMode);
      fsyncFile(temporaryPath);
    } catch (error) {
      throw new MaintenanceError(
        "RESTORE_FAILED",
        `Could not stage the backup for restore: ${errorMessage(error)}`,
      );
    }

    verifyRestorableDatabase(temporaryPath, "RESTORE_FAILED", "The staged backup");
    assertNoSidecars(databasePath);

    try {
      renameSync(temporaryPath, databasePath);
      fsyncDirectory(dirname(databasePath));
    } catch (error) {
      throw new MaintenanceError(
        "RESTORE_FAILED",
        `Could not replace the database: ${errorMessage(error)}`,
      );
    }

    return {
      backupPath,
      databasePath,
      bytes: statSync(databasePath).size,
      safetyCopyPath,
    };
  } finally {
    rmSync(temporaryPath, { force: true });
  }
}
