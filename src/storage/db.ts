// Minimal promise wrapper around IndexedDB.
// Stores: `projects` (Project JSON, key = id) and `blobs` (original image Blob, key = asset id).

import type { Project } from '../model/types';

const DB_NAME = 'wireframer';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name: 'projects' | 'blobs', mode: IDBTransactionMode) {
  const db = await open();
  return db.transaction(name, mode).objectStore(name);
}

export async function putProject(p: Project) {
  await wrap((await store('projects', 'readwrite')).put(p));
}

export async function getProject(id: string): Promise<Project | undefined> {
  return wrap((await store('projects', 'readonly')).get(id));
}

export async function listProjects(): Promise<Project[]> {
  const all = await wrap((await store('projects', 'readonly')).getAll());
  return (all as Project[]).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteProjectRecord(id: string) {
  await wrap((await store('projects', 'readwrite')).delete(id));
}

export async function putBlob(id: string, blob: Blob) {
  await wrap((await store('blobs', 'readwrite')).put(blob, id));
}

export async function getBlob(id: string): Promise<Blob | undefined> {
  return wrap((await store('blobs', 'readonly')).get(id));
}

export async function deleteBlob(id: string) {
  await wrap((await store('blobs', 'readwrite')).delete(id));
}
