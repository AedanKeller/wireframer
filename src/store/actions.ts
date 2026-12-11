import { frameFromPreset, FULL_WIDTH_TYPES, KIND_INFO, makeBehavior, makeElement, newId, newPage, nextPageName } from '../model/defaults';
import type { Asset, Behavior, ElementType, Fidelity, Frame, Page, Project, ProjectKind, Theme, WElement } from '../model/types';
import { commit, currentPage, getState, setState } from './store';

// ---------------- page-scoped element helpers ----------------

/** Elements of the page being edited. */
export function pageElements(): WElement[] {
  return currentPage().elements;
}

export function maxZ(els: WElement[] = pageElements()) {
  return els.reduce((m, e) => Math.max(m, e.zIndex), 0);
}

export function getElement(id: string): WElement | undefined {
  return pageElements().find((e) => e.id === id);
}

export function selectedElements(): WElement[] {
  const set = new Set(getState().selection);
  return pageElements().filter((e) => set.has(e.id));
}

/** Replace one page's elements (the current page by default). Returns `p` unchanged if `fn` returns the same array. */
export function editPage(p: Project, fn: (els: WElement[]) => WElement[], pageId = getState().pageId): Project {
  let i = p.pages.findIndex((pg) => pg.id === pageId);
  if (i < 0) i = 0;
  const pg = p.pages[i];
  const elements = fn(pg.elements);
  if (elements === pg.elements) return p;
  const pages = [...p.pages];
  pages[i] = { ...pg, elements };
  return { ...p, pages };
}

export function mapElements(p: Project, ids: Iterable<string>, fn: (e: WElement) => WElement): Project {
  const set = new Set(ids);
  return editPage(p, (els) => {
    let changed = false;
    const next = els.map((e) => {
      if (!set.has(e.id)) return e;
      const n = fn(e);
      if (n !== e) changed = true;
      return n;
    });
    return changed ? next : els;
  });
}

export function addElements(els: WElement[], select = true) {
  commit((p) => editPage(p, (cur) => [...cur, ...els]), undefined, select ? { selection: els.map((e) => e.id) } : {});
}

/**
 * Place a new element. `dock` (used for palette clicks) pins navbars to the
 * top and tab bars to the bottom of the frame.
 */
/** In documents and slides these fill the text column when placed. */
const COLUMN_TYPES: ReadonlySet<ElementType> = new Set<ElementType>([
  'heading',
  'paragraph',
  'bullet-list',
  'numbered-list',
  'quote',
  'caption',
  'code-block',
  'toc',
  'table',
  'chart',
  'image-placeholder',
  'alert',
  'divider',
  'video',
  'map',
  'card',
  'accordion',
]);

const BOTTOM_DOCK: ReadonlySet<ElementType> = new Set<ElementType>(['tabbar', 'footer', 'bottom-sheet']);

export function placeElement(type: ElementType, at: { x: number; y: number }, opts: { dock?: boolean } = {}): WElement {
  const p = getState().project;
  const { width: fw, height: fh } = p.frame;
  const el = makeElement(type, at, maxZ() + 1);
  const m = KIND_INFO[p.kind].margin;
  if (m) {
    // Documents and slides: body content spans the text column between the margins.
    if (COLUMN_TYPES.has(type)) {
      el.w = fw - 2 * m;
      el.x = m;
    }
    if (opts.dock && (type === 'page-header' || type === 'page-footer')) {
      el.x = m;
      el.w = fw - 2 * m;
      el.y = type === 'page-header' ? Math.round(m / 2 - el.h / 2) : Math.round(fh - m / 2 - el.h / 2);
    }
    if (opts.dock && type === 'page-number') {
      el.x = fw - m - el.w;
      el.y = Math.round(fh - m / 2 - el.h / 2);
    }
  }
  if (FULL_WIDTH_TYPES.has(type)) {
    el.x = 0;
    el.w = fw;
    if (opts.dock && type === 'navbar') el.y = 0;
    if (opts.dock && BOTTOM_DOCK.has(type)) el.y = fh - el.h;
  }
  if (opts.dock && type === 'sidebar') {
    el.x = 0;
    el.y = 0;
    el.h = fh;
  }
  if (opts.dock && type === 'fab') {
    const bar = pageElements().find((e) => e.type === 'tabbar');
    el.x = fw - el.w - 16;
    el.y = fh - el.h - 16 - (bar ? bar.h : 0);
  }
  addElements([el]);
  setState({ tool: 'select' });
  return el;
}

/**
 * Where a palette click should put a new element: horizontally centered in the
 * frame, below the most recently added element so screens stack top-down.
 * Falls back to `fallback` (the visible center) when there is no room left.
 */
/** Docked or floating elements that the top-down flow should ignore. */
const FLOATING: ReadonlySet<ElementType> = new Set<ElementType>([...BOTTOM_DOCK, 'fab', 'sidebar', 'toast', 'tooltip', 'menu', 'page-header', 'page-footer', 'page-number']);

export function flowPosition(w: number, h: number, fallback: { x: number; y: number }): { x: number; y: number } {
  const p = getState().project;
  const snap = (v: number) => (getState().gridSnap ? Math.round(v / 8) * 8 : Math.round(v));
  const inFrame = pageElements().filter(
    (e) => e.type !== 'sticky-note' && e.type !== 'freehand' && !FLOATING.has(e.type) && e.x < p.frame.width && e.y < p.frame.height && e.x + e.w > 0,
  );
  const last = inFrame.sort((a, b) => b.zIndex - a.zIndex)[0];
  const x = snap((p.frame.width - w) / 2);
  // Full-width blocks (navbar → hero image) stack flush; everything else gets a 16px gap.
  const full = (ww: number) => ww >= p.frame.width * 0.9;
  const gap = last && full(last.w) && full(w) ? 0 : 16;
  const y = last ? snap(last.y + last.h + gap) : KIND_INFO[p.kind].margin;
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
    (p) =>
      editPage(p, (els) =>
        els
          .filter((e) => !sel.has(e.id))
          // drop open-modal links pointing at removed elements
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
      ),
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
  let z = maxZ();
  addElements(els.map((e) => cloneElement(e, offset, offset, ++z)));
}

let clipboard: WElement[] = [];
export function copySelected() {
  clipboard = selectedElements().map((e) => structuredClone(e));
}
export function paste() {
  if (!clipboard.length) return;
  let z = maxZ();
  addElements(clipboard.sort((a, b) => a.zIndex - b.zIndex).map((e) => cloneElement(e, 16, 16, ++z)));
  clipboard = clipboard.map((e) => ({ ...e, x: e.x + 16, y: e.y + 16 }));
}

export function selectAll() {
  setState({ selection: pageElements().map((e) => e.id), editingId: null });
}

export function nudge(dx: number, dy: number) {
  updateSelected((e) => ({ ...e, x: e.x + dx, y: e.y + dy }), 'nudge');
}

/** Move selection one step forward/backward in stacking order. */
export function reorder(dir: 1 | -1) {
  const sel = new Set(getState().selection);
  if (!sel.size) return;
  commit((p) =>
    editPage(p, (els) => {
      const sorted = [...els].sort((a, b) => a.zIndex - b.zIndex);
      const idx = sorted.map((e, i) => (sel.has(e.id) ? i : -1)).filter((i) => i >= 0);
      const order = dir === 1 ? [...idx].reverse() : idx;
      for (const i of order) {
        const j = i + dir;
        if (j < 0 || j >= sorted.length || sel.has(sorted[j].id)) continue;
        [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
      }
      const z = new Map(sorted.map((e, i) => [e.id, i + 1]));
      return els.map((e) => (e.zIndex === z.get(e.id) ? e : { ...e, zIndex: z.get(e.id)! }));
    }),
  );
}

// ---------------- pages ----------------

export function switchPage(pageId: string) {
  if (pageId === getState().pageId) return;
  setState({ pageId, selection: [], editingId: null, tool: 'select' });
}

/** Add a page after the current one. Switches to it unless `stay`. */
export function addPage(name?: string, opts: { stay?: boolean } = {}): Page {
  const { project, pageId } = getState();
  const page = newPage(name?.trim() || nextPageName(project.pages, KIND_INFO[project.kind].unit));
  commit(
    (p) => {
      const i = p.pages.findIndex((x) => x.id === pageId);
      const pages = [...p.pages];
      pages.splice(i + 1, 0, page);
      return { ...p, pages };
    },
    undefined,
    opts.stay ? {} : { pageId: page.id, selection: [], editingId: null },
  );
  return page;
}

export function renamePage(id: string, name: string, coalesceKey?: string) {
  commit((p) => ({ ...p, pages: p.pages.map((pg) => (pg.id === id ? { ...pg, name } : pg)) }), coalesceKey);
}

export function duplicatePage(id: string) {
  const src = getState().project.pages.find((p) => p.id === id);
  if (!src) return;
  const idMap = new Map(src.elements.map((e) => [e.id, newId()]));
  const elements = src.elements.map((e) => ({
    ...cloneElement(e, 0, 0, e.zIndex),
    id: idMap.get(e.id)!,
  }));
  // keep in-page links (open modal) pointing at the copies
  for (const e of elements)
    e.behaviors = e.behaviors.map((b) =>
      b.params.targetId && idMap.has(b.params.targetId) ? { ...b, params: { ...b.params, targetId: idMap.get(b.params.targetId) } } : b,
    );
  const names = new Set(getState().project.pages.map((p) => p.name.toLowerCase()));
  let name = `${src.name} copy`;
  for (let i = 2; names.has(name.toLowerCase()); i++) name = `${src.name} copy ${i}`;
  const page: Page = { id: newId('pg'), name, elements };
  commit(
    (p) => {
      const i = p.pages.findIndex((x) => x.id === id);
      const pages = [...p.pages];
      pages.splice(i + 1, 0, page);
      return { ...p, pages };
    },
    undefined,
    { pageId: page.id, selection: [], editingId: null },
  );
}

/** Delete a page (never the last one). Links to it become free-text destinations. */
export function deletePage(id: string) {
  const { project, pageId } = getState();
  if (project.pages.length <= 1) return;
  const i = project.pages.findIndex((p) => p.id === id);
  if (i < 0) return;
  const removed = project.pages[i];
  const nextActive = id === pageId ? project.pages[i + 1]?.id ?? project.pages[i - 1].id : pageId;
  commit(
    (p) => ({
      ...p,
      pages: p.pages
        .filter((pg) => pg.id !== id)
        .map((pg) =>
          pg.elements.some((e) => e.behaviors.some((b) => b.params.targetPageId === id))
            ? {
                ...pg,
                elements: pg.elements.map((e) => ({
                  ...e,
                  behaviors: e.behaviors.map((b) =>
                    b.params.targetPageId === id
                      ? { ...b, params: { ...b.params, targetPageId: undefined, targetLabel: b.params.targetLabel || removed.name } }
                      : b,
                  ),
                })),
              }
            : pg,
        ),
    }),
    undefined,
    { pageId: nextActive, selection: id === pageId ? [] : getState().selection, editingId: null },
  );
}

export function movePage(id: string, dir: -1 | 1) {
  commit((p) => {
    const i = p.pages.findIndex((x) => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= p.pages.length) return p;
    const pages = [...p.pages];
    [pages[i], pages[j]] = [pages[j], pages[i]];
    return { ...p, pages };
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

export function setFidelity(fidelity: Fidelity) {
  commit((p) => ({ ...p, fidelity }));
}

/** Switch what is being designed; moves the frame to that kind's default size unless it is custom. */
export function setKind(kind: ProjectKind) {
  commit(
    (p) => ({ ...p, kind, frame: p.frame.preset === 'custom' ? p.frame : frameFromPreset(KIND_INFO[kind].defaultPreset) }),
    undefined,
    { fitRequest: getState().fitRequest + 1 },
  );
}

export function updatePage(id: string, patch: Partial<Pick<Page, 'notes' | 'prompt'>>, coalesceKey?: string) {
  commit((p) => ({ ...p, pages: p.pages.map((pg) => (pg.id === id ? { ...pg, ...patch } : pg)) }), coalesceKey);
}

export function renameProject(name: string) {
  commit((p) => ({ ...p, name }), 'rename');
}

export function addAssetWithElement(asset: Asset, el: WElement) {
  commit(
    (p) => editPage({ ...p, assets: [...p.assets, asset] }, (els) => [...els, el]),
    undefined,
    { selection: [el.id], tool: 'select' },
  );
}

export function updateAsset(id: string, patch: Partial<Asset>, coalesceKey?: string) {
  commit((p) => ({ ...p, assets: p.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)) }), coalesceKey);
}
