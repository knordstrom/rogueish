import type { GameState } from "../engine/game";
import { createSave, parseSave } from "./saveFormat";
import type { CurrentSave } from "./saveFormat";

export const LOCAL_SAVE_DB_NAME = "rogueish-local";
export const LOCAL_SAVE_STORE_NAME = "saves";
export const LOCAL_SAVE_KEY = "active";
export const LOCAL_CONFIRMED_KEY = "confirmed";
export const LOCAL_TAIL_KEY = "tail";

export interface CachedSnapshot {
  slotId: string;
  revision: number;
  save: CurrentSave;
}

let databasePromise: Promise<IDBDatabase> | null = null;
let operationQueue: Promise<unknown> = Promise.resolve();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDatabase(): Promise<IDBDatabase> {
  if (!hasIndexedDb()) {
    return Promise.reject(new Error("IndexedDB is unavailable"));
  }

  if (!databasePromise) {
    databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(LOCAL_SAVE_DB_NAME, 1);

      request.onupgradeneeded = () => {
        const database = request.result;

        if (!database.objectStoreNames.contains(LOCAL_SAVE_STORE_NAME)) {
          database.createObjectStore(LOCAL_SAVE_STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        databasePromise = null;
        reject(request.error ?? new Error("could not open the local save database"));
      };
    });
  }

  return databasePromise;
}

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = operationQueue.then(operation, operation);
  operationQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

async function writeValue(key: string, value: unknown): Promise<void> {
  const database = await openDatabase();

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(LOCAL_SAVE_STORE_NAME, "readwrite");
    transaction.objectStore(LOCAL_SAVE_STORE_NAME).put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("local save failed"));
    transaction.onabort = () => reject(transaction.error ?? new Error("local save was aborted"));
  });
}

async function readValue(key: string): Promise<unknown> {
  const database = await openDatabase();
  const transaction = database.transaction(LOCAL_SAVE_STORE_NAME, "readonly");
  return requestResult(transaction.objectStore(LOCAL_SAVE_STORE_NAME).get(key));
}

async function deleteValue(key: string): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(LOCAL_SAVE_STORE_NAME, "readwrite");
  transaction.objectStore(LOCAL_SAVE_STORE_NAME).delete(key);
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("could not clear local save"));
    transaction.onabort = () => reject(transaction.error ?? new Error("local save clear aborted"));
  });
}

async function writeEnvelope(envelope: CurrentSave): Promise<void> {
  await writeValue(LOCAL_SAVE_KEY, envelope);
}

async function readEnvelope(): Promise<unknown> {
  return readValue(LOCAL_SAVE_KEY);
}

async function deleteEnvelope(): Promise<void> {
  await deleteValue(LOCAL_SAVE_KEY);
}

export function saveLocalGame(game: GameState): Promise<void> {
  if (!hasIndexedDb()) {
    return Promise.resolve();
  }

  return enqueue(() => writeEnvelope(createSave(game)));
}

export function loadLocalSave(): Promise<CurrentSave | null> {
  if (!hasIndexedDb()) {
    return Promise.resolve(null);
  }

  return enqueue(async () => {
    try {
      const raw = await readEnvelope();

      if (raw === undefined) {
        return null;
      }

      const parsed = parseSave(raw);

      if (!parsed.ok) {
        await deleteEnvelope();
        return null;
      }

      return parsed.save;
    } catch {
      return null;
    }
  });
}

export async function loadLocalGame(): Promise<GameState | null> {
  const save = await loadLocalSave();
  return save?.game ?? null;
}

export function clearLocalGame(options: { strict?: boolean } = {}): Promise<void> {
  if (!hasIndexedDb()) {
    return Promise.resolve();
  }

  return enqueue(async () => {
    try {
      await deleteEnvelope();
    } catch (error) {
      if (options.strict) {
        throw error;
      }
      // A failed cache clear must not take the running game down.
    }
  });
}

async function readCachedSnapshot(key: string): Promise<CachedSnapshot | null> {
  const raw = await readValue(key);

  if (raw === undefined || typeof raw !== "object" || raw === null) {
    return null;
  }

  const record = raw as Partial<CachedSnapshot>;
  const parsed = parseSave(record.save);

  if (typeof record.slotId !== "string" || typeof record.revision !== "number" || !parsed.ok) {
    await deleteValue(key);
    return null;
  }

  return { slotId: record.slotId, revision: record.revision, save: parsed.save };
}

export function saveLocalTail(slotId: string, revision: number, game: GameState): Promise<void> {
  if (!hasIndexedDb()) {
    return Promise.resolve();
  }

  return enqueue(() => writeValue(LOCAL_TAIL_KEY, { slotId, revision, save: createSave(game) }));
}

export function loadLocalTail(): Promise<CachedSnapshot | null> {
  if (!hasIndexedDb()) {
    return Promise.resolve(null);
  }

  return enqueue(async () => {
    try {
      return await readCachedSnapshot(LOCAL_TAIL_KEY);
    } catch {
      return null;
    }
  });
}

export function saveLocalConfirmed(
  slotId: string,
  revision: number,
  save: CurrentSave,
  clearTail = true,
): Promise<void> {
  if (!hasIndexedDb()) {
    return Promise.resolve();
  }

  return enqueue(async () => {
    await writeValue(LOCAL_CONFIRMED_KEY, { slotId, revision, save });

    if (clearTail) {
      await deleteValue(LOCAL_TAIL_KEY);
    }
  });
}

export function loadLocalConfirmed(): Promise<CachedSnapshot | null> {
  if (!hasIndexedDb()) {
    return Promise.resolve(null);
  }

  return enqueue(async () => {
    try {
      return await readCachedSnapshot(LOCAL_CONFIRMED_KEY);
    } catch {
      return null;
    }
  });
}

export function clearLocalTail(): Promise<void> {
  if (!hasIndexedDb()) {
    return Promise.resolve();
  }

  return enqueue(async () => {
    try {
      await deleteValue(LOCAL_TAIL_KEY);
    } catch {
      // Cache cleanup must not take the running game down.
    }
  });
}

export function clearLocalSyncCache(options: { strict?: boolean } = {}): Promise<void> {
  if (!hasIndexedDb()) {
    return Promise.resolve();
  }

  return enqueue(async () => {
    try {
      await deleteValue(LOCAL_CONFIRMED_KEY);
      await deleteValue(LOCAL_TAIL_KEY);
    } catch (error) {
      if (options.strict) {
        throw error;
      }
      // Cache cleanup must not take the running game down.
    }
  });
}
