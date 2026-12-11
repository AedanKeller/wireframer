// In-memory cache of asset blobs + object URLs, backed by IndexedDB.

import { getBlob, putBlob } from './db';

const blobs = new Map<string, Blob>();
const urls = new Map<string, string>();

export function assetUrl(id: string): string | undefined {
  let u = urls.get(id);
  if (!u) {
    const b = blobs.get(id);
    if (!b) return undefined;
    u = URL.createObjectURL(b);
    urls.set(id, u);
  }
  return u;
}

export function assetBlob(id: string): Blob | undefined {
  return blobs.get(id);
}

export async function storeAssetBlob(id: string, blob: Blob) {
  blobs.set(id, blob);
  await putBlob(id, blob);
}

/** Load blobs for the given asset ids from IndexedDB into memory. */
export async function loadAssetBlobs(ids: string[]) {
  await Promise.all(
    ids
      .filter((id) => !blobs.has(id))
      .map(async (id) => {
        const b = await getBlob(id);
        if (b) blobs.set(id, b);
      }),
  );
}
