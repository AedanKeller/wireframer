import { beforeEach, describe, expect, it } from 'vitest';
import { migrateProject } from '../../model/migrate';
import { buildDesignJson, buildSpec, pageImagePaths } from '../spec';
import {
  addElements,
  addPage,
  deletePage,
  duplicatePage,
  movePage,
  pageElements,
  renamePage,
  switchPage,
  updateElement,
} from '../../store/actions';
import { getState, loadProject, undo, redo } from '../../store/store';
import { beh, el, heroAsset, landing, page, project } from './fixtures';

function twoPages() {
  const base = landing();
  const home = base.pages[0];
  home.elements = home.elements.map((e) =>
    e.id === 'cta' ? { ...e, behaviors: [...e.behaviors, beh({ trigger: 'click', effect: 'navigate', params: { targetPageId: 'pg2' } })] } : e,
  );
  return {
    ...base,
    pages: [
      home,
      page('pg2', 'Trail list', [
        el('navbar', 'nav2', 0, 0, 390, 64, { label: 'Top bar' }),
        el('list-item', 'li1', 20, 80, 350, 64, { text: 'Eagle Peak' }),
        el('image', 'thumb', 20, 160, 350, 200, { assetId: 'a_hero', label: 'Trail photo' }),
      ]),
      page('pg3', 'About', []),
    ],
  };
}

describe('multi-page spec', () => {
  it('names page images by index and slug; single page keeps wireframe.png', () => {
    expect(pageImagePaths([page('a', 'Home', [])])).toEqual([{ image: 'wireframe.png', annotatedImage: 'wireframe-annotated.png' }]);
    expect(pageImagePaths([page('a', 'Home', []), page('b', 'Trail List!', [])]).map((p) => p.image)).toEqual([
      'wireframes/01-home.png',
      'wireframes/02-trail-list.png',
    ]);
  });

  it('writes a page map, per-page sections and page-aware navigation', () => {
    const { markdown, pages } = buildSpec(twoPages());
    expect(pages).toHaveLength(3);
    expect(markdown).toContain('This is a multi-page UI wireframe with 3 pages.');
    expect(markdown).toContain('## Pages');
    expect(markdown).toContain('- Page 1 "Home" (start page): wireframes/01-home.png');
    expect(markdown).toContain('  - #7 Button "Get Started": on click/tap → navigate to page "Trail list"');
    expect(markdown).toContain('Not linked from any page: "About".');
    expect(markdown).toContain('## Page 2: Trail list\n\nImage: wireframes/02-trail-list.png (annotated: wireframes/02-trail-list-annotated.png)');
    expect(markdown).toContain('### Element tree');
    // numbering restarts per page
    expect(markdown).toContain('- #2 List item "Eagle Peak"');
    // a shared asset is exported once and lists users on both pages
    expect(markdown).toContain('| assets/hero-mountains.jpg | use-as-is | 2400×1600 | Home #4, Trail list #3 |');
    expect(markdown.match(/^## Element tree/m)).toBeNull();
  });

  it('design.json lists pages with their images and refs', () => {
    const p = twoPages();
    const json = buildDesignJson(p, buildSpec(p));
    expect(json.version).toBe(2);
    expect(json.pages.map((x) => x.image)).toEqual(['wireframes/01-home.png', 'wireframes/02-trail-list.png', 'wireframes/03-about.png']);
    expect(json.pages[1].refs).toEqual({ nav2: 1, li1: 2, thumb: 3 });
  });
});

describe('migrating version 1 projects', () => {
  it('turns the old elements array into a Home page without losing anything', () => {
    const v1 = {
      version: 1,
      id: 'old',
      name: 'My old wireframe',
      theme: { styles: ['modern'], vibe: 'calm' },
      frame: { preset: 'phone', width: 390, height: 844 },
      elements: [
        { id: 'e1', type: 'button', x: 1, y: 2, w: 3, h: 4, zIndex: 1, text: 'Go', behaviors: [{ id: 'b', trigger: 'hover', effect: 'hover-lift', params: {}, description: '' }] },
        { id: 'e2', type: 'rect', x: 0, y: 0, w: 10, h: 10, zIndex: 2 },
      ],
      assets: [heroAsset],
      createdAt: 1,
      updatedAt: 2,
    };
    const p = migrateProject(v1);
    expect(p.version).toBe(2);
    expect(p.id).toBe('old');
    expect(p.name).toBe('My old wireframe');
    expect(p.theme).toMatchObject({ styles: ['modern'], vibe: 'calm' });
    expect(p.pages).toHaveLength(1);
    expect(p.pages[0].name).toBe('Home');
    expect(p.pages[0].elements.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(p.pages[0].elements[0].behaviors).toHaveLength(1);
    expect(p.pages[0].elements[1]).toMatchObject({ label: '', note: '', rotation: 0, behaviors: [] });
    expect(p.assets).toEqual([heroAsset]);
    expect('elements' in p).toBe(false);
  });

  it('leaves current projects intact', () => {
    const p = twoPages();
    const m = migrateProject(JSON.parse(JSON.stringify(p)));
    expect(m.pages.map((x) => x.id)).toEqual(['pg1', 'pg2', 'pg3']);
    expect(m.pages[1].elements).toHaveLength(3);
  });
});

describe('page actions', () => {
  beforeEach(() => loadProject(twoPages()));

  it('edits only the current page and undo returns to the page it happened on', () => {
    switchPage('pg2');
    updateElement('li1', { text: 'Bear Lake' });
    switchPage('pg1');
    expect(pageElements().some((e) => e.id === 'li1')).toBe(false);
    undo();
    expect(getState().pageId).toBe('pg2');
    expect(pageElements().find((e) => e.id === 'li1')?.text).toBe('Eagle Peak');
    redo();
    expect(pageElements().find((e) => e.id === 'li1')?.text).toBe('Bear Lake');
  });

  it('adds, renames, moves and duplicates pages', () => {
    const pg = addPage('Checkout');
    expect(getState().pageId).toBe(pg.id);
    expect(getState().project.pages.map((p) => p.name)).toEqual(['Home', 'Checkout', 'Trail list', 'About']);
    addElements([el('button', 'pay', 20, 700, 350, 52, { text: 'Pay' })]);
    renamePage(pg.id, 'Payment');
    movePage(pg.id, 1);
    expect(getState().project.pages.map((p) => p.name)).toEqual(['Home', 'Trail list', 'Payment', 'About']);
    duplicatePage(pg.id);
    const names = getState().project.pages.map((p) => p.name);
    expect(names).toContain('Payment copy');
    const copy = getState().project.pages.find((p) => p.name === 'Payment copy')!;
    expect(copy.elements).toHaveLength(1);
    expect(copy.elements[0].id).not.toBe('pay');
  });

  it('deleting a page keeps links readable and is undoable', () => {
    deletePage('pg2');
    const p = getState().project;
    expect(p.pages.map((x) => x.id)).toEqual(['pg1', 'pg3']);
    const nav = p.pages[0].elements.find((e) => e.id === 'cta')!.behaviors.find((b) => b.effect === 'navigate')!;
    expect(nav.params).toMatchObject({ targetPageId: undefined, targetLabel: 'Trail list' });
    undo();
    expect(getState().project.pages.map((x) => x.id)).toEqual(['pg1', 'pg2', 'pg3']);
  });

  it('never deletes the last page', () => {
    loadProject(project([]));
    deletePage(getState().project.pages[0].id);
    expect(getState().project.pages).toHaveLength(1);
  });
});
