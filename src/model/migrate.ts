import { newId, newProject } from './defaults';
import type { Page, Project, WElement } from './types';

type Loose<T> = { [K in keyof T]?: unknown };

function fixElement(e: WElement): WElement {
  const le = e as Loose<WElement>;
  return {
    ...e,
    rotation: typeof le.rotation === 'number' ? e.rotation : 0,
    label: typeof le.label === 'string' ? e.label : '',
    note: typeof le.note === 'string' ? e.note : '',
    behaviors: Array.isArray(le.behaviors) ? e.behaviors : [],
  };
}

/**
 * Bring any stored project (IndexedDB record, design.json) up to the current shape.
 * Version 1 projects had a single `elements` array; it becomes one page named "Home"
 * so nothing drawn before pages existed is lost.
 */
export function migrateProject(input: unknown): Project {
  const raw = (input ?? {}) as Partial<Project> & { elements?: WElement[] };
  const base = newProject();
  let pages: Page[];
  if (Array.isArray(raw.pages) && raw.pages.length) {
    pages = raw.pages.map((pg, i) => ({
      id: pg.id || newId('pg'),
      name: typeof pg.name === 'string' ? pg.name : `Page ${i + 1}`,
      elements: (Array.isArray(pg.elements) ? pg.elements : []).map(fixElement),
      ...(typeof pg.notes === 'string' ? { notes: pg.notes } : {}),
      ...(typeof pg.prompt === 'string' ? { prompt: pg.prompt } : {}),
    }));
  } else {
    pages = [{ id: newId('pg'), name: 'Home', elements: (Array.isArray(raw.elements) ? raw.elements : []).map(fixElement) }];
  }
  const { elements: _legacy, ...rest } = raw;
  return {
    ...base,
    ...rest,
    version: 2,
    theme: { ...base.theme, ...(raw.theme ?? {}) },
    frame: raw.frame ?? base.frame,
    kind: raw.kind === 'document' || raw.kind === 'presentation' ? raw.kind : 'ui',
    fidelity: raw.fidelity === 'liberty' ? 'liberty' : 'exact',
    pages,
    assets: Array.isArray(raw.assets) ? raw.assets : [],
  };
}

export function allElements(p: Pick<Project, 'pages'>): WElement[] {
  return p.pages.flatMap((pg) => pg.elements);
}
