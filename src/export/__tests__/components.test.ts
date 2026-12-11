import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { COMPONENT_TYPES } from '../../model/types';
import { ELEMENT_DEFAULTS, makeElement } from '../../model/defaults';
import { ElementShape } from '../../canvas/renderers/ElementShape';
import { placeElement } from '../../store/actions';
import { getState, loadProject } from '../../store/store';
import { buildSpec } from '../spec';
import { el, project } from './fixtures';

const specOf = (...els: Parameters<typeof el>[]) => buildSpec(project(els.map((a) => el(...a)))).markdown;

describe('extended component library', () => {
  it('renders every component type to non-empty SVG without throwing', () => {
    const ctx = { assetUrl: () => undefined, assets: [] };
    for (const type of COMPONENT_TYPES) {
      const e = makeElement(type, { x: 0, y: 0 }, 1);
      const svg = renderToStaticMarkup(createElement('svg', null, createElement(ElementShape, { el: e, ctx })));
      expect(svg.length, type).toBeGreaterThan(30);
      expect(svg, type).not.toContain('NaN');
    }
  });

  it('describes a search bar with its placeholder', () => {
    const md = specOf(['search', 's', 20, 80, 350, 44, { text: 'Search trails' }]);
    expect(md).toContain('Search bar "Search trails"');
    expect(md).not.toContain('copy: placeholder');
  });

  it('lists items with the selected one, and flags default items as placeholder', () => {
    const md = specOf(
      ['tabs', 't', 0, 80, 390, 48, { items: ['Nearby', 'Saved', 'Recent'], selectedIndex: 1 }],
      ['segmented', 'g', 20, 160, 320, 36, { items: [...ELEMENT_DEFAULTS.segmented.items!], selectedIndex: 0 }],
    );
    expect(md).toContain('items: "Nearby", "Saved", "Recent" (selected: "Saved")');
    expect(md).toContain('items: "Day", "Week", "Month" (selected: "Day")');
    expect(md).toContain('copy: placeholder, write real items that fit this screen');
    expect(md.match(/copy: placeholder/g)).toHaveLength(1);
  });

  it('notes which accordion section is expanded', () => {
    const md = specOf(
      ['accordion', 'a', 20, 80, 350, 176, { items: ['Shipping', 'Returns'], selectedIndex: -1 }],
      ['accordion', 'b', 20, 300, 350, 176, { items: ['Fees', 'Refunds'], selectedIndex: 1 }],
    );
    expect(md).toContain('sections: "Shipping", "Returns" (expanded: none)');
    expect(md).toContain('sections: "Fees", "Refunds" (expanded: "Refunds")');
  });

  it('describes tables, values and variants', () => {
    const md = specOf(
      ['table', 'tb', 20, 80, 350, 200, { items: ['Name', 'Miles'], rows: 6, cols: 2 }],
      ['rating', 'r', 20, 300, 120, 24, { value: 4, count: 5 }],
      ['pagination', 'pg', 20, 340, 240, 36, { value: 2, count: 9 }],
      ['progress', 'pr', 20, 400, 300, 8, { value: 60 }],
      ['chart', 'c', 20, 420, 350, 200, { variant: 'line' }],
      ['button', 'b', 20, 640, 160, 48, { text: 'Cancel', variant: 'secondary' }],
      ['alert', 'al', 20, 700, 350, 64, { text: 'Trail closed', variant: 'warning' }],
    );
    expect(md).toContain('table: 6 rows × 2 columns');
    expect(md).toContain('columns: "Name", "Miles"');
    expect(md).toContain('rating: 4 of 5 stars');
    expect(md).toContain('page 2 of 9');
    expect(md).toContain('progress: 60%');
    expect(md).toContain('chart type: line');
    expect(md).toContain('style: secondary');
    expect(md).toContain('alert type: warning');
  });

  it('docks footers to the bottom, sidebars to the left and FABs above the tab bar', () => {
    loadProject(project([]));
    const { width, height } = getState().project.frame;
    const footer = placeElement('footer', { x: 40, y: 40 }, { dock: true });
    expect([footer.x, footer.w, footer.y + footer.h]).toEqual([0, width, height]);
    const side = placeElement('sidebar', { x: 40, y: 40 }, { dock: true });
    expect([side.x, side.y, side.h]).toEqual([0, 0, height]);
    const bar = placeElement('tabbar', { x: 40, y: 40 }, { dock: true });
    const fab = placeElement('fab', { x: 40, y: 40 }, { dock: true });
    expect(fab.x + fab.w).toBe(width - 16);
    expect(fab.y + fab.h).toBe(height - 16 - bar.h);
  });
});
