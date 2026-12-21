import { openDB } from 'idb';
import type { Library } from './types';

const DB_NAME = 'filmstory';
const STORE = 'library';
const ACTIVE_KEY = 'active';

const dbPromise = openDB(DB_NAME, 1, {
  upgrade(db) {
    if (!db.objectStoreNames.contains(STORE)) {
      db.createObjectStore(STORE);
    }
  },
});

export async function loadLibrary(): Promise<Library | null> {
  try {
    const db = await dbPromise;
    const stored = (await db.get(STORE, ACTIVE_KEY)) as Library | undefined;
    if (!stored || stored.schemaVersion !== 1) return null;
    return stored;
  } catch {
    return null;
  }
}

export async function saveLibrary(library: Library): Promise<void> {
  try {
    const db = await dbPromise;
    await db.put(STORE, library, ACTIVE_KEY);
  } catch {
    // The library still works in memory if the browser refuses storage.
  }
}

export async function clearLibrary(): Promise<void> {
  try {
    const db = await dbPromise;
    await db.delete(STORE, ACTIVE_KEY);
  } catch {
    // Ignore storage failures on clear.
  }
}
