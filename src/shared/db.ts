import type { CaptureRecord } from './types';

const DB_NAME = 'screenshots';
const STORE = 'captures';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); resolve(r.result); };
    t.onerror = t.onabort = () => { db.close(); reject(t.error); };
  });
}

export const putCapture = (rec: CaptureRecord) => tx('readwrite', (s) => s.put(rec)).then(() => undefined);
export const getCapture = (id: string) => tx<CaptureRecord | undefined>('readonly', (s) => s.get(id));
export const deleteCapture = (id: string) => tx('readwrite', (s) => s.delete(id)).then(() => undefined);

export async function listCaptures(): Promise<CaptureRecord[]> {
  const all = await tx<CaptureRecord[]>('readonly', (s) => s.getAll());
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function clearCaptures(): Promise<void> {
  await tx('readwrite', (s) => s.clear());
}

/** Оставляет только `keep` самых новых записей. */
export async function pruneHistory(keep: number): Promise<void> {
  const all = await listCaptures();
  await Promise.all(all.slice(Math.max(0, keep)).map((r) => deleteCapture(r.id)));
}
