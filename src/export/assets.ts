import type { Asset } from '../model/types';

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/svg+xml': 'svg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];

/**
 * Make a safe, LLM/filesystem-friendly filename:
 * lowercase ASCII, kebab-case, [a-z0-9-] base, extension derived from the MIME type.
 */
export function sanitizeFilename(original: string, mimeType: string): string {
  const fromName = original.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  let ext = MIME_EXT[mimeType] ?? fromName ?? 'bin';
  if (ext === 'jpeg') ext = 'jpg';
  let base = original.replace(/\.[a-z0-9]+$/i, '');
  base = base
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip accents
    .toLowerCase()
    .replace(/[\s_.]+/g, '-')
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  if (!base) base = 'image';
  return `${base}.${ext}`;
}

/** Append -2, -3, … before the extension until the name is unused (case-insensitive). */
export function uniqueFilename(name: string, existing: Iterable<string>): string {
  const taken = new Set([...existing].map((s) => s.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  const m = name.match(/^(.*?)(\.[^.]+)?$/)!;
  const base = m[1] || 'image';
  const ext = m[2] ?? '';
  for (let i = 2; ; i++) {
    const candidate = `${base}-${i}${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Sanitize + dedupe a filename the user typed when renaming an asset. */
export function renameAssetFilename(assets: Asset[], id: string, typed: string): string {
  const a = assets.find((x) => x.id === id);
  if (!a) return typed;
  const clean = sanitizeFilename(typed, a.mimeType);
  return uniqueFilename(
    clean,
    assets.filter((x) => x.id !== id).map((x) => x.filename),
  );
}

/**
 * Final export filenames for the assets that are actually used.
 * Re-sanitizes and re-dedupes defensively (projects may come from hand-edited JSON).
 * Returns asset id → path relative to bundle root ("assets/<file>").
 */
export function exportAssetPaths(assets: Asset[], usedIds: Set<string>): Map<string, string> {
  const out = new Map<string, string>();
  const taken: string[] = [];
  for (const a of assets) {
    if (!usedIds.has(a.id)) continue;
    const clean = sanitizeFilename(a.filename, a.mimeType);
    const name = uniqueFilename(clean, taken);
    taken.push(name);
    out.set(a.id, `assets/${name}`);
  }
  return out;
}
