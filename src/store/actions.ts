import { makeBehavior, makeElement, newId } from '../model/defaults';
import type { Asset, Behavior, ElementType, Frame, Project, Theme, WElement } from '../model/types';
import { commit, getState, setState } from './store';

export function maxZ(p: Project) {
  return p.elements.reduce((m, e) => Math.max(m, e.zIndex), 0);
}

export function getElement(id: string): WElement | undefined {
  return getState().project.elements.find((e) => e.id === id);
}

export function selectedElements(): WElement[] {
  const { project, selection } = getState();
  const set = new Set(selection);
  return project.elements.filter((e) => set.has(e.id));
}

export function mapElements(p: Project, ids: Iterable<string>, fn: (e: WElement) => WElement): Project {
  const set = new Set(ids);
  let changed = false;
  const elements = p.elements.map((e) => {
    if (!set.has(e.id)) return e;
    const n = fn(e);
    if (n !== e) changed = true;
    return n;
  });
  return changed ? { ...p, elements } : p;
}

export function addElements(els: WElement[], select = true) {
  commit((p) => ({ ...p, elements: [...p.elements, ...els] }), undefined, select ? { selection: els.map((e) => e.id) } : {});
}

/**
 * Place a new element. `dock` (used for palette clicks) pins navbars to the
 * top and tab bars to the bottom of the frame.
 */
export function placeElement(type: ElementType, at: { x: number; y: number }, opts: { dock?: boolean } = {}): WElement {
  const p = getState().project;
  const el = makeElement(type, at, maxZ(p) + 1);
  if (type === 'navbar' || type === 'tabbar') {
    el.x = 0;
    el.w = p.frame.width;
    if (opts.dock) el.y = type === 'navbar' ? 0 : p.frame.height - el.h;
  }
  addElements([el]);
  setState({ tool: 'select' });
  return el;
}

/**
 * Where a palette click should put a new element: horizontally centered in the
 * frame, 16px below the most recently added element so screens stack top-down.
 * Falls back to `fallback` (the visible center) when there is no room left.
 */
export function flowPosition(w: number, h: number, fallback: { x: number; y: number }): { x: number; y: number } {
  const p = getState().project;
  const snap = (v: number) => (getState().gridSnap ? Math.round(v / 8) * 8 : Math.round(v));
  const inFrame = p.elements.filter(
    (e) => e.type !== 'sticky-note' && e.type !== 'freehand' && e.type !== 'tabbar' && e.x < p.frame.width && e.y < p.frame.height && e.x + e.w > 0,
  );
  const last = inFrame.sort((a, b) => b.zIndex - a.zIndex)[0];
  const x = snap((p.frame.width - w) / 2);
  // Full-width blocks (navbar → hero image) stack flush; everything else gets a 16px gap.
  const full = (ww: number) => ww >= p.frame.width * 0.9;
  const gap = last && full(last.w) && full(w) ? 0 : 16;
  const y = last ? snap(last.y + last.h + gap) : 0;
  if (y + h <= p.frame.height) return { x, y };
  return { x: snap(fallback.x - w / 2), y: snap(fallback.y - h / 2) };
}

export function updateElement(id: string, patch: Partial<WElement>, coalesceKey?: string) {
  commit((p) => mapElements(p, [id], (e) => ({ ...e, ...patch })), coalesceKey);
}

export function updateSelected(fn: (e: WElement) => WElement, coalesceKey?: string) {
  commit((p) => mapElements(p, getState().selection, fn), coalesceKey);
}

export function deleteSelected() {
  const sel = new Set(getState().selection);
  if (!sel.size) return;
  commit(
    (p) => ({
      ...p,
      // also drop open-modal links pointing at removed elements
      elements: p.elements
        .filter((e) => !sel.has(e.id))
        .map((e) =>
          e.behaviors.some((b) => b.params.targetId && sel.has(b.params.targetId))
            ? {
                ...e,
                behaviors: e.behaviors.map((b) =>
                  b.params.targetId && sel.has(b.params.targetId) ? { ...b, params: { ...b.params, targetId: undefined } } : b,
                ),
              }
            : e,
        ),
    }),
    undefined,
    { selection: [], editingId: null },
  );
}

export function cloneElement(e: WElement, dx: number, dy: number, z: number): WElement {
  return {
    ...e,
    id: newId(),
    x: e.x + dx,
    y: e.y + dy,
    zIndex: z,
    points: e.points ? [...e.points] : undefined,
    behaviors: e.behaviors.map((b) => ({ ...b, id: newId('b'), params: { ...b.params } })),
  };
}

export function duplicateSelected(offset = 16) {
  const els = selectedElements().sort((a, b) => a.zIndex - b.zIndex);
  if (!els.length) return;
  let z = maxZ(getState().project);
  addElements(els.map((e) => cloneElement(e, offset, offset, ++z)));
}

let clipboard: WElement[] = [];
export function copySelected() {
  clipboard = selectedElements().map((e) => structuredClone(e));
}
export function paste() {
  if (!clipboard.length) return;
  let z = maxZ(getState().project);
  addElements(clipboard.sort((a, b) => a.zIndex - b.zIndex).map((e) => cloneElement(e, 16, 16, ++z)));
  clipboard = clipboard.map((e) => ({ ...e, x: e.x + 16, y: e.y + 16 }));
}

export function selectAll() {
  setState({ selection: getState().project.elements.map((e) => e.id), editingId: null });
}

export function nudge(dx: number, dy: number) {
  updateSelected((e) => ({ ...e, x: e.x + dx, y: e.y + dy }), 'nudge');
}

/** Move selection one step forward/backward in stacking order. */
export function reorder(dir: 1 | -1) {
  const sel = new Set(getState().selection);
  if (!sel.size) return;
  commit((p) => {
    const sorted = [...p.elements].sort((a, b) => a.zIndex - b.zIndex);
    const idx = sorted.map((e, i) => (sel.has(e.id) ? i : -1)).filter((i) => i >= 0);
    const order = dir === 1 ? [...idx].reverse() : idx;
    for (const i of order) {
      const j = i + dir;
      if (j < 0 || j >= sorted.length || sel.has(sorted[j].id)) continue;
      [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
    }
    const z = new Map(sorted.map((e, i) => [e.id, i + 1]));
    return { ...p, elements: p.elements.map((e) => (e.zIndex === z.get(e.id) ? e : { ...e, zIndex: z.get(e.id)! })) };
  });
}

// ---------------- behaviors ----------------

export function addBehavior(elId: string, b: Behavior = makeBehavior()) {
  commit((p) => mapElements(p, [elId], (e) => ({ ...e, behaviors: [...e.behaviors, b] })));
}

export function updateBehavior(elId: string, bId: string, patch: Partial<Behavior>, coalesceKey?: string) {
  commit(
    (p) =>
      mapElements(p, [elId], (e) => ({
        ...e,
        behaviors: e.behaviors.map((b) => (b.id === bId ? { ...b, ...patch } : b)),
      })),
    coalesceKey,
  );
}

export function removeBehavior(elId: string, bId: string) {
  commit((p) => mapElements(p, [elId], (e) => ({ ...e, behaviors: e.behaviors.filter((b) => b.id !== bId) })));
}

// ---------------- theme / frame / project ----------------

export function updateTheme(patch: Partial<Theme>, coalesceKey?: string) {
  commit((p) => ({ ...p, theme: { ...p.theme, ...patch } }), coalesceKey);
}

export function setFrame(frame: Frame) {
  commit((p) => ({ ...p, frame }), undefined, { fitRequest: getState().fitRequest + 1 });
}

export function renameProject(name: string) {
  commit((p) => ({ ...p, name }), 'rename');
}

export function addAssetWithElement(asset: Asset, el: WElement) {
  commit(
    (p) => ({ ...p, assets: [...p.assets, asset], elements: [...p.elements, el] }),
    undefined,
    { selection: [el.id], tool: 'select' },
  );
}

export function updateAsset(id: string, patch: Partial<Asset>, coalesceKey?: string) {
  commit((p) => ({ ...p, assets: p.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)) }), coalesceKey);
}
