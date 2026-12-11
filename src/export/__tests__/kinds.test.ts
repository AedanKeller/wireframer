import { describe, expect, it } from 'vitest';
import { frameFromPreset, newProject } from '../../model/defaults';
import { migrateProject } from '../../model/migrate';
import { addPage, flowPosition, placeElement, setFidelity, setKind } from '../../store/actions';
import { getState, loadProject } from '../../store/store';
import { buildSpec } from '../spec';
import { el, landing, page, project } from './fixtures';

describe('fidelity mode', () => {
  it('defaults to exact and switches the spec to liberty wording', () => {
    const p = landing();
    expect(buildSpec(p).markdown).toContain('## Mode: Exact');
    const md = buildSpec({ ...p, fidelity: 'liberty' }).markdown;
    expect(md).toContain('## Mode: Liberty');
    expect(md).toContain('This wireframe is the idea, not the blueprint.');
    expect(md).toContain('Use them as a rough guide to placement and emphasis.');
    expect(md).not.toContain('## Mode: Exact');
  });

  it('is undoable state on the project', () => {
    loadProject(project([]));
    setFidelity('liberty');
    expect(getState().project.fidelity).toBe('liberty');
  });
});

describe('AI requests', () => {
  it('lists element and page requests, apart from visible copy', () => {
    const p = project([
      el('button', 'cta', 20, 700, 350, 48, { text: 'Get started', prompt: 'make this red' }),
      el('heading', 'h', 20, 80, 350, 40, { text: 'Find your trail' }),
    ]);
    p.pages[0].prompt = 'add a testimonial section';
    const md = buildSpec(p).markdown;
    expect(md).toContain('## AI requests\n\n- This whole page: "add a testimonial section"\n- #2 Button "Get started": "make this red"');
    expect(md).toContain('  AI request: "make this red"');
    expect(md).not.toContain('text: "make this red"');
  });

  it('survives migration and appears in design data', () => {
    const p = project([el('card', 'c', 0, 0, 100, 100, { prompt: 'soft shadow' })]);
    const m = migrateProject(JSON.parse(JSON.stringify(p)));
    expect(m.pages[0].elements[0].prompt).toBe('soft shadow');
  });
});

describe('documents and presentations', () => {
  it('old projects migrate to a website with exact mode', () => {
    const { kind: _k, fidelity: _f, ...old } = project([]);
    const m = migrateProject(old);
    expect([m.kind, m.fidelity]).toEqual(['ui', 'exact']);
  });

  it('new documents start on a Letter page; presentations on a 16:9 title slide', () => {
    const d = newProject('Report', 'document');
    expect([d.frame.width, d.frame.height, d.pages[0].name]).toEqual([816, 1056, 'Page 1']);
    const s = newProject('Deck', 'presentation');
    expect([s.frame.width, s.frame.height, s.pages[0].name]).toEqual([1280, 720, 'Title slide']);
  });

  it('switching kind moves the frame to that kind’s default size', () => {
    loadProject(project([]));
    setKind('presentation');
    expect(getState().project.frame).toEqual(frameFromPreset('slide-16x9'));
    addPage();
    expect(getState().project.pages.map((p) => p.name)).toEqual(['Home', 'Slide 2']);
  });

  it('places body content in the text column and docks page furniture', () => {
    loadProject(newProject('Report', 'document'));
    const h = placeElement('heading', flowPosition(320, 40, { x: 0, y: 0 }), { dock: true });
    expect([h.x, h.y, h.w]).toEqual([72, 72, 816 - 144]);
    const para = placeElement('paragraph', flowPosition(320, 72, { x: 0, y: 0 }), { dock: true });
    expect(para.y).toBe(128);
    const num = placeElement('page-number', { x: 0, y: 0 }, { dock: true });
    expect(num.x + num.w).toBe(816 - 72);
    expect(num.y).toBeGreaterThan(1056 - 72);
  });

  it('writes a presentation spec with slides and speaker notes', () => {
    const base = project([]);
    const p = {
      ...base,
      kind: 'presentation' as const,
      frame: frameFromPreset('slide-16x9'),
      pages: [
        page('s1', 'Title slide', [el('heading', 'h', 64, 280, 1152, 80, { text: 'Q3 review' })]),
        { ...page('s2', 'Results', [el('bullet-list', 'b', 64, 160, 1152, 120, { items: ['Revenue up', 'Churn down'] })]), notes: 'Pause here for questions.' },
      ],
    };
    const md = buildSpec(p).markdown;
    expect(md).toMatch(/^# Presentation wireframe spec:/);
    expect(md).toContain('This is a presentation (slide deck) wireframe with 2 slides.');
    expect(md).toContain('Produce a slide deck');
    expect(md).toContain('- Slide 16:9, 1280×720 px');
    expect(md).toContain('## Slides');
    expect(md).toContain('## Slide 2: Results');
    expect(md).toContain('Speaker notes: "Pause here for questions."');
    expect(md).toContain('items: "Revenue up", "Churn down"');
    expect(md).not.toContain('start page');
  });

  it('writes a document spec with page details', () => {
    const p = { ...project([el('paragraph', 'p', 72, 72, 672, 80, { text: 'Body' })]), kind: 'document' as const, frame: frameFromPreset('a4') };
    const md = buildSpec(p).markdown;
    expect(md).toMatch(/^# Document wireframe spec:/);
    expect(md).toContain('This is a document wireframe with one page.');
    expect(md).toContain('- A4 page, portrait (210×297 mm at 96 dpi), 794×1123 px');
    expect(md).toContain('Produce a document');
  });
});
