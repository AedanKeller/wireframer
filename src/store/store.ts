import { useSyncExternalStore } from 'react';
import { newProject } from '../model/defaults';
import type { Project } from '../model/types';

export type Tool =
  | 'select'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'text'
  | 'freehand'
  | 'sticky-note';

export type PanelTab = 'element' | 'behaviors' | 'theme';

export interface EditorState {
  project: Project;
  selection: string[];
  tool: Tool;
  gridSnap: boolean;
  editingId: string | null;
  panelTab: PanelTab;
  canUndo: boolean;
  canRedo: boolean;
  /** Bumped to ask the canvas to re-fit the frame. */
  fitRequest: number;
}

let state: EditorState = {
  project: newProject(),
  selection: [],
  tool: 'select',
  gridSnap: true,
  editingId: null,
  panelTab: 'element',
  canUndo: false,
  canRedo: false,
  fitRequest: 0,
};

const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getState(): EditorState {
  return state;
}

export function setState(patch: Partial<EditorState>) {
  state = { ...state, ...patch };
  emit();
}

/** Selector must return a stable reference (a slice of state or a primitive). */
export function useStore<T>(selector: (s: EditorState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state));
}

// ---------------- history ----------------

type Snapshot = Pick<Project, 'name' | 'frame' | 'theme' | 'elements' | 'assets'>;

const MAX_HISTORY = 100;
const past: Snapshot[] = [];
const future: Snapshot[] = [];
let lastKey: string | null = null;
let gestureStart: Snapshot | null = null;

function snap(p: Project): Snapshot {
  // Project data is treated as immutable, so references are enough.
  return { name: p.name, frame: p.frame, theme: p.theme, elements: p.elements, assets: p.assets };
}

function sameSnap(a: Snapshot, b: Snapshot) {
  return a.name === b.name && a.frame === b.frame && a.theme === b.theme && a.elements === b.elements && a.assets === b.assets;
}

function pushPast(s: Snapshot) {
  past.push(s);
  if (past.length > MAX_HISTORY) past.shift();
  future.length = 0;
}

function syncFlags(extra: Partial<EditorState> = {}) {
  setState({ canUndo: past.length > 0, canRedo: future.length > 0, ...extra });
}

function withProject(p: Project, extra: Partial<EditorState> = {}) {
  syncFlags({ project: { ...p, updatedAt: Date.now() }, ...extra });
}

/**
 * Apply an undoable change. Consecutive commits with the same `coalesceKey`
 * (e.g. typing in one field) collapse into a single undo step.
 */
export function commit(fn: (p: Project) => Project, coalesceKey?: string, extra: Partial<EditorState> = {}) {
  const before = state.project;
  const next = fn(before);
  if (next === before) return;
  if (!coalesceKey || coalesceKey !== lastKey) pushPast(snap(before));
  lastKey = coalesceKey ?? null;
  withProject(next, extra);
}

/** Ends coalescing (e.g. on field blur) so the next edit starts a new undo step. */
export function breakCoalesce() {
  lastKey = null;
}

/** Start a continuous gesture (drag / resize / draw). */
export function beginGesture() {
  gestureStart = snap(state.project);
  lastKey = null;
}

/** Update during a gesture without recording history. */
export function live(fn: (p: Project) => Project, extra: Partial<EditorState> = {}) {
  const next = fn(state.project);
  if (next === state.project) {
    if (Object.keys(extra).length) setState(extra);
    return;
  }
  setState({ project: { ...next, updatedAt: Date.now() }, ...extra });
}

/** Finish a gesture: records one undo step if anything changed. */
export function endGesture() {
  if (gestureStart && !sameSnap(gestureStart, snap(state.project))) pushPast(gestureStart);
  gestureStart = null;
  syncFlags();
}

function restore(s: Snapshot) {
  const p = { ...state.project, ...s };
  const ids = new Set(p.elements.map((e) => e.id));
  syncFlags({ project: p, selection: state.selection.filter((id) => ids.has(id)), editingId: null });
}

export function undo() {
  const prev = past.pop();
  if (!prev) return;
  future.push(snap(state.project));
  lastKey = null;
  restore(prev);
}

export function redo() {
  const next = future.pop();
  if (!next) return;
  past.push(snap(state.project));
  lastKey = null;
  restore(next);
}

/** Replace the whole project (open / new) and reset history. */
export function loadProject(p: Project) {
  past.length = 0;
  future.length = 0;
  lastKey = null;
  gestureStart = null;
  setState({
    project: p,
    selection: [],
    editingId: null,
    canUndo: false,
    canRedo: false,
    fitRequest: state.fitRequest + 1,
  });
}
