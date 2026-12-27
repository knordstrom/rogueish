import { createHash, randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { SaveStore } from "../src/db/store.js";
import {
  MaintenanceError,
  backupDatabase,
  publishBackupFile,
  restoreDatabase,
} from "../src/db/backup.js";

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()!();
  }
});

function tempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), "rogueish-backup-"));
  cleanups.push(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function randomKey(): string {
  return randomBytes(32).toString("base64url");
}

function openStore(path: string): SaveStore {
  const store = new SaveStore({
    path,
    maxSlots: 10,
    maxSnapshotBytes: 1_000_000,
    maxTotalBytes: 10_000_000,
    leaseTtlMs: 60_000,
    now: () => Date.parse("2026-12-27T12:00:00.000Z"),
  });
  cleanups.push(() => {
    try {
      store.close();
    } catch {
      // The test already closed the store explicitly.
    }
  });
  return store;
}

function seedGame(path: string): { playerId: string; slotId: string; key: string } {
  const store = openStore(path);
  const key = randomKey();
  const playerId = store.registerPlayer(key);
  const slot = store.insertSlot({
    playerId,
    label: "Original run",
    seed: 42,
    turn: 3,
    area: "Millbrook",
    snapshot: JSON.stringify({ game: { turns: 3, marker: "original" } }),
    schemaVersion: 10,
    generatorVersion: 11,
    contentVersion: 12,
  });
  store.close();
  return { playerId, slotId: slot.id, key };
}

function rowCounts(path: string): { players: number; slots: number; migrations: number } {
  // A normal connection checkpoints and removes WAL sidecars on close; a read-only connection
  // can leave them behind, which is exactly what the restore guard rejects.
  const database = new DatabaseSync(path);

  try {
    const players = database.prepare("SELECT COUNT(*) AS count FROM players").get() as {
      count: number;
    };
    const slots = database.prepare("SELECT COUNT(*) AS count FROM slots").get() as {
      count: number;
    };
    const migrations = database
      .prepare("SELECT COUNT(*) AS count FROM schema_migrations")
      .get() as {
      count: number;
    };
    return { players: players.count, slots: slots.count, migrations: migrations.count };
  } finally {
    database.close();
  }
}

function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function failure(work: () => unknown): MaintenanceError {
  try {
    work();
  } catch (error) {
    if (error instanceof MaintenanceError) {
      return error;
    }

    throw error;
  }

  throw new Error("expected a MaintenanceError");
}

function rawDatabase(path: string, sql: string): void {
  const database = new DatabaseSync(path);

  try {
    database.exec(sql);
  } finally {
    database.close();
  }
}

describe("online database backup", () => {
  it("copies committed data from a live database into a self-contained file", () => {
    const directory = tempDirectory();
    const source = join(directory, "live.sqlite");
    const first = join(directory, "backups", "first.sqlite");
    const second = join(directory, "backups", "second.sqlite");
    const { playerId, slotId } = seedGame(source);
    const store = openStore(source);

    const result = backupDatabase({ sourcePath: source, destinationPath: first });

    expect(result.sourcePath).toBe(source);
    expect(result.destinationPath).toBe(first);
    expect(result.bytes).toBeGreaterThan(0);
    expect(result.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(rowCounts(first)).toEqual({ players: 1, slots: 1, migrations: 1 });

    const database = new DatabaseSync(first, { readOnly: true });
    try {
      expect(database.prepare("SELECT id, player_id, label FROM slots").get()).toMatchObject({
        id: slotId,
        player_id: playerId,
        label: "Original run",
      });
    } finally {
      database.close();
    }

    store.insertSlot({
      playerId,
      label: "Second run",
      seed: 43,
      turn: 4,
      area: "Millbrook",
      snapshot: "{}",
      schemaVersion: 10,
      generatorVersion: 11,
      contentVersion: 12,
    });
    backupDatabase({ sourcePath: source, destinationPath: second });

    expect(rowCounts(first).slots).toBe(1);
    expect(rowCounts(second).slots).toBe(2);
  });

  it("creates backups with owner-only permissions", () => {
    const directory = tempDirectory();
    const source = join(directory, "live.sqlite");
    const destination = join(directory, "backup.sqlite");
    seedGame(source);

    backupDatabase({ sourcePath: source, destinationPath: destination });

    expect(statSync(destination).mode & 0o777).toBe(0o600);
  });

  it("publishes a finished backup atomically without replacing an existing destination", () => {
    const directory = tempDirectory();
    const temporary = join(directory, "pending.sqlite");
    const destination = join(directory, "backup.sqlite");
    writeFileSync(temporary, "new backup");

    publishBackupFile(temporary, destination);

    expect(existsSync(temporary)).toBe(false);
    expect(readFileSync(destination, "utf8")).toBe("new backup");

    const conflictingTemporary = join(directory, "pending-again.sqlite");
    writeFileSync(conflictingTemporary, "newer backup");
    const error = failure(() => publishBackupFile(conflictingTemporary, destination));

    expect(error.code).toBe("BACKUP_DESTINATION_EXISTS");
    expect(readFileSync(destination, "utf8")).toBe("new backup");
    expect(existsSync(conflictingTemporary)).toBe(true);
  });

  it("refuses to overwrite an existing destination and leaves it untouched", () => {
    const directory = tempDirectory();
    const source = join(directory, "live.sqlite");
    const destination = join(directory, "backup.sqlite");
    seedGame(source);
    writeFileSync(destination, "existing backup");
    const before = sha256(destination);

    const error = failure(() =>
      backupDatabase({ sourcePath: source, destinationPath: destination }),
    );

    expect(error.code).toBe("BACKUP_DESTINATION_EXISTS");
    expect(sha256(destination)).toBe(before);
  });

  it("reports a missing source database", () => {
    const directory = tempDirectory();

    const error = failure(() =>
      backupDatabase({
        sourcePath: join(directory, "missing.sqlite"),
        destinationPath: join(directory, "backup.sqlite"),
      }),
    );

    expect(error.code).toBe("BACKUP_SOURCE_MISSING");
  });

  it("rejects a directory as the source", () => {
    const directory = tempDirectory();

    const error = failure(() =>
      backupDatabase({
        sourcePath: directory,
        destinationPath: join(directory, "backup.sqlite"),
      }),
    );

    expect(error.code).toBe("BACKUP_SOURCE_MISSING");
    expect(error.message).toContain("not a file");
  });

  it("refuses to back up an in-memory database", () => {
    const directory = tempDirectory();

    const error = failure(() =>
      backupDatabase({
        sourcePath: ":memory:",
        destinationPath: join(directory, "backup.sqlite"),
      }),
    );

    expect(error.code).toBe("BACKUP_MEMORY_SOURCE");
  });

  it("reports a source that is not a SQLite database", () => {
    const directory = tempDirectory();
    const source = join(directory, "not-sqlite.sqlite");
    writeFileSync(source, "not a database");

    const error = failure(() =>
      backupDatabase({ sourcePath: source, destinationPath: join(directory, "backup.sqlite") }),
    );

    expect(error.code).toBe("BACKUP_FAILED");
  });
});

describe("database restore", () => {
  it("replaces the live database with a verified backup and keeps a safety copy", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    const backup = join(directory, "backup.sqlite");
    seedGame(live);
    backupDatabase({ sourcePath: live, destinationPath: backup });
    rawDatabase(live, "DELETE FROM slots; DELETE FROM players;");
    expect(rowCounts(live)).toEqual({ players: 0, slots: 0, migrations: 1 });

    const result = restoreDatabase({ backupPath: backup, databasePath: live, confirm: true });

    expect(result.safetyCopyPath).not.toBeNull();
    expect(result.bytes).toBeGreaterThan(0);
    expect(rowCounts(live)).toEqual({ players: 1, slots: 1, migrations: 1 });
    expect(rowCounts(result.safetyCopyPath!)).toEqual({ players: 0, slots: 0, migrations: 1 });
  });

  it("requires explicit confirmation before touching the live database", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    const backup = join(directory, "backup.sqlite");
    seedGame(live);
    backupDatabase({ sourcePath: live, destinationPath: backup });
    const before = sha256(live);

    const error = failure(() =>
      restoreDatabase({ backupPath: backup, databasePath: live, confirm: false }),
    );

    expect(error.code).toBe("RESTORE_CONFIRMATION_REQUIRED");
    expect(sha256(live)).toBe(before);
  });

  it("gives new restored databases private permissions and preserves an existing target's mode", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    const backup = join(directory, "backup.sqlite");
    const newTarget = join(directory, "restored", "new.sqlite");
    seedGame(live);
    backupDatabase({ sourcePath: live, destinationPath: backup });

    restoreDatabase({ backupPath: backup, databasePath: newTarget, confirm: true });
    expect(statSync(newTarget).mode & 0o777).toBe(0o600);

    chmodSync(live, 0o640);
    restoreDatabase({ backupPath: backup, databasePath: live, confirm: true });
    expect(statSync(live).mode & 0o777).toBe(0o640);
  });

  it("can restore into a new database file without a safety copy", () => {
    const directory = tempDirectory();
    const source = join(directory, "source.sqlite");
    const backup = join(directory, "backup.sqlite");
    const target = join(directory, "restored", "new.sqlite");
    seedGame(source);
    backupDatabase({ sourcePath: source, destinationPath: backup });

    const result = restoreDatabase({ backupPath: backup, databasePath: target, confirm: true });

    expect(result.safetyCopyPath).toBeNull();
    expect(rowCounts(target)).toEqual({ players: 1, slots: 1, migrations: 1 });
  });

  it("honors an explicit choice to skip the safety copy", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    const backup = join(directory, "backup.sqlite");
    seedGame(live);
    backupDatabase({ sourcePath: live, destinationPath: backup });
    rawDatabase(live, "DELETE FROM slots; DELETE FROM players;");

    const result = restoreDatabase({
      backupPath: backup,
      databasePath: live,
      confirm: true,
      safetyCopy: false,
    });

    expect(result.safetyCopyPath).toBeNull();
    expect(rowCounts(live)).toEqual({ players: 1, slots: 1, migrations: 1 });
  });

  it.each(["-wal", "-shm", "-journal"])(
    "refuses to restore while the target has a %s sidecar",
    (suffix) => {
      const directory = tempDirectory();
      const live = join(directory, "live.sqlite");
      const backup = join(directory, "backup.sqlite");
      seedGame(live);
      backupDatabase({ sourcePath: live, destinationPath: backup });
      writeFileSync(`${live}${suffix}`, "");
      const before = sha256(live);

      const error = failure(() =>
        restoreDatabase({ backupPath: backup, databasePath: live, confirm: true }),
      );

      expect(error.code).toBe("RESTORE_TARGET_UNSAFE");
      expect(error.message).toContain(suffix);
      expect(sha256(live)).toBe(before);
    },
  );

  it("refuses a symlink as the restore target", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    const backup = join(directory, "backup.sqlite");
    const link = join(directory, "link.sqlite");
    seedGame(live);
    backupDatabase({ sourcePath: live, destinationPath: backup });
    symlinkSync(live, link);

    const error = failure(() =>
      restoreDatabase({ backupPath: backup, databasePath: link, confirm: true }),
    );

    expect(error.code).toBe("RESTORE_TARGET_UNSAFE");
  });

  it("refuses a directory as the restore target", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    const backup = join(directory, "backup.sqlite");
    const target = join(directory, "target.sqlite");
    seedGame(live);
    backupDatabase({ sourcePath: live, destinationPath: backup });
    mkdirSync(target);

    const error = failure(() =>
      restoreDatabase({ backupPath: backup, databasePath: target, confirm: true }),
    );

    expect(error.code).toBe("RESTORE_TARGET_UNSAFE");
  });

  it("rejects a backup that does not have the game schema", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    const backup = join(directory, "not-a-game.sqlite");
    seedGame(live);
    rawDatabase(backup, "CREATE TABLE unrelated (id INTEGER);");
    const before = sha256(live);

    const error = failure(() =>
      restoreDatabase({ backupPath: backup, databasePath: live, confirm: true }),
    );

    expect(error.code).toBe("RESTORE_BACKUP_INVALID");
    expect(error.message).toContain("missing game tables");
    expect(sha256(live)).toBe(before);
  });

  it("rejects a backup with no applied migrations", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    const backup = join(directory, "backup.sqlite");
    seedGame(live);
    backupDatabase({ sourcePath: live, destinationPath: backup });
    rawDatabase(backup, "DELETE FROM schema_migrations;");

    const error = failure(() =>
      restoreDatabase({ backupPath: backup, databasePath: live, confirm: true }),
    );

    expect(error.code).toBe("RESTORE_BACKUP_INVALID");
    expect(error.message).toContain("no applied schema migrations");
  });

  it("rejects a corrupt backup", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    const backup = join(directory, "corrupt.sqlite");
    seedGame(live);
    writeFileSync(backup, "this is not a database");

    const error = failure(() =>
      restoreDatabase({ backupPath: backup, databasePath: live, confirm: true }),
    );

    expect(error.code).toBe("RESTORE_BACKUP_INVALID");
  });

  it("rejects a missing backup", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    seedGame(live);

    const error = failure(() =>
      restoreDatabase({
        backupPath: join(directory, "missing.sqlite"),
        databasePath: live,
        confirm: true,
      }),
    );

    expect(error.code).toBe("RESTORE_BACKUP_MISSING");
  });

  it("refuses the same file as backup and target", () => {
    const directory = tempDirectory();
    const live = join(directory, "live.sqlite");
    seedGame(live);

    const error = failure(() =>
      restoreDatabase({ backupPath: live, databasePath: live, confirm: true }),
    );

    expect(error.code).toBe("RESTORE_SAME_DATABASE");
  });

  it("does not overwrite a corrupt target when the safety copy cannot be made", () => {
    const directory = tempDirectory();
    const source = join(directory, "source.sqlite");
    const backup = join(directory, "backup.sqlite");
    const live = join(directory, "live.sqlite");
    seedGame(source);
    backupDatabase({ sourcePath: source, destinationPath: backup });
    writeFileSync(live, "corrupt live database");
    const before = sha256(live);

    const error = failure(() =>
      restoreDatabase({ backupPath: backup, databasePath: live, confirm: true }),
    );

    expect(error.code).toBe("RESTORE_FAILED");
    expect(sha256(live)).toBe(before);
  });
});
