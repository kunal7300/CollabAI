import type { BoardChanges } from "./save-queue";
export interface LocalDraft {
  version: number;
  changes: BoardChanges;
  files: Record<string, unknown>;
}
let connection: Promise<IDBDatabase> | undefined;
function open() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("collabai-drafts", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("boards");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return connection;
}
export async function saveLocalDraft(key: string, value: LocalDraft | null) {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("boards", "readwrite"),
      store = tx.objectStore("boards");
    if (value) store.put(value, key);
    else store.delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export async function readLocalDraft(key: string) {
  const db = await open();
  return new Promise<LocalDraft | undefined>((resolve, reject) => {
    const req = db.transaction("boards").objectStore("boards").get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
