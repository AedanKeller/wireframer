import JSZip from 'jszip';
import { newId, newProject } from '../model/defaults';
import type { Asset, Project, WElement } from '../model/types';
import { exportAssetPaths } from '../export/assets';
import { assetBlob, loadAssetBlobs, storeAssetBlob } from './blobs';
import { deleteBlob, deleteProjectRecord, getProject, listProjects, putProject } from './db';
import { getState, loadProject, subscribe } from '../store/store';

const LAST_KEY = 'wireframer:lastProjectId';

export async function openProjectById(id: string): Promise<boolean> {
  const p = await getProject(id);
  if (!p) return false;
  await loadAssetBlobs(p.assets.map((a) => a.id));
  loadProject(migrate(p));
  localStorage.setItem(LAST_KEY, p.id);
  return true;
}

export async function createNewProject() {
  const p = newProject();
  await putProject(p);
  loadProject(p);
  localStorage.setItem(LAST_KEY, p.id);
}

export async function deleteProject(id: string) {
  const p = await getProject(id);
  if (p) for (const a of p.assets) await deleteBlob(a.id);
  await deleteProjectRecord(id);
  if (getState().project.id === id) {
    const rest = await listProjects();
    if (rest.length) await openProjectById(rest[0].id);
    else await createNewProject();
  }
}

export { listProjects };

/** Fill defaults for fields that older or hand-edited files may lack. */
function migrate(p: Project): Project {
  const loose = p as Partial<Project>;
  return {
    ...newProject(),
    ...p,
    theme: { styles: [], vibe: '', ...(loose.theme as Partial<Project['theme']>) },
    elements: (loose.elements ?? []).map((e) => {
      const le = e as Partial<WElement>;
      return { ...e, rotation: le.rotation ?? 0, label: le.label ?? '', note: le.note ?? '', behaviors: le.behaviors ?? [] };
    }),
    assets: loose.assets ?? [],
  };
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let lastSaved: Project | null = null;
export let saveStatus: 'saved' | 'saving' | 'error' = 'saved';

/** Load the last project (or create one) and start debounced autosave. */
export async function initPersistence() {
  const last = localStorage.getItem(LAST_KEY);
  let ok = false;
  if (last) ok = await openProjectById(last).catch(() => false);
  if (!ok) {
    const all = await listProjects().catch(() => []);
    if (all.length) ok = await openProjectById(all[0].id);
  }
  if (!ok) await createNewProject();
  lastSaved = getState().project;

  subscribe(() => {
    const p = getState().project;
    if (p === lastSaved) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const cur = getState().project;
      try {
        await putProject(cur);
        lastSaved = cur;
        localStorage.setItem(LAST_KEY, cur.id);
      } catch (err) {
        console.error('Autosave failed', err);
      }
    }, 500);
  });
  window.addEventListener('beforeunload', () => {
    const cur = getState().project;
    if (cur !== lastSaved) void putProject(cur);
  });
}

// ---------------- .zip project files ----------------

/** Save the project as a .zip: design.json + assets/ (same layout as the AI bundle). */
export async function saveProjectZip(project: Project): Promise<Blob> {
  const used = new Set(project.elements.filter((e) => e.assetId).map((e) => e.assetId!));
  const paths = exportAssetPaths(project.assets, used);
  const zip = new JSZip();
  zip.file(
    'design.json',
    JSON.stringify(
      {
        format: 'wireframer/design',
        version: 1,
        project: { ...project, assets: project.assets.filter((a) => used.has(a.id)).map((a) => ({ ...a, path: paths.get(a.id) })) },
      },
      null,
      2,
    ),
  );
  for (const [id, path] of paths) {
    const b = assetBlob(id);
    if (b) zip.file(path, b);
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/** Open a saved project .zip or an exported AI bundle (both contain design.json + assets/). */
export async function openProjectZip(file: Blob): Promise<void> {
  const zip = await JSZip.loadAsync(file);
  const json = zip.file('design.json') ?? zip.file(/(^|\/)design\.json$/)[0];
  if (!json) throw new Error('No design.json found in this zip.');
  const root = json.name.replace(/design\.json$/, '');
  const data = JSON.parse(await json.async('string'));
  const raw: Project & { assets: (Asset & { path?: string | null })[] } = data.project ?? data;
  if (!raw || !Array.isArray(raw.elements)) throw new Error('design.json is not a wireframer project.');

  // Fresh ids so re-opening the same file never collides with an existing project's blobs.
  const idMap = new Map<string, string>();
  const assets: Asset[] = [];
  for (const a of raw.assets ?? []) {
    const entry = zip.file(root + (a.path || `assets/${a.filename}`));
    if (!entry) continue;
    const blob = new Blob([await entry.async('arraybuffer')], { type: a.mimeType });
    const id = newId('a');
    idMap.set(a.id, id);
    await storeAssetBlob(id, blob);
    const { path: _path, ...rest } = a;
    assets.push({ ...rest, id });
  }
  const project = migrate({
    ...raw,
    id: newId('p'),
    assets,
    elements: raw.elements.map((e) => (e.assetId ? { ...e, assetId: idMap.get(e.assetId) ?? e.assetId } : e)),
    updatedAt: Date.now(),
  });
  await putProject(project);
  loadProject(project);
  localStorage.setItem(LAST_KEY, project.id);
}
