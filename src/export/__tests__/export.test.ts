import { describe, expect, it } from 'vitest';
import type { Behavior } from '../../model/types';
import { sanitizeFilename, uniqueFilename, exportAssetPaths } from '../assets';
import { serializeBehavior } from '../behaviors';
import { aabb } from '../geometry';
import { groupRows } from '../order';
import { describePosition } from '../position';
import { buildDesignJson, buildSpec } from '../spec';
import { analyze } from '../tree';
import { beh, el, heroAsset, landing, moodAsset, project, screen } from './fixtures';

const ids = (nodes: { el: { id: string } }[]) => nodes.map((n) => n.el.id);

describe('containment tree', () => {
  it('nests by smallest containing container and keeps roots in reading order', () => {
    const a = analyze(screen(landing()));
    expect(ids(a.roots)).toEqual(['nav', 'hero', 'title', 'sub', 'cta']);
    const nav = a.byId.get('nav')!;
    expect(ids(nav.children)).toEqual(['logo', 'menu']);
    expect(a.ordered.map((n) => n.ref)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(a.byId.get('logo')!.ref).toBe(2);
  });

  it('handles nested cards: picks the tightest container', () => {
    const p = project([
      el('rect', 'list', 0, 100, 390, 500),
      el('card', 'card1', 16, 116, 358, 200),
      el('image', 'img1', 24, 124, 120, 120, { assetId: 'x' }),
      el('text', 'txt1', 160, 130, 200, 24, { text: 'Title' }),
      el('button', 'btn1', 160, 260, 100, 40, { text: 'Buy' }),
      el('icon', 'ico', 170, 268, 24, 24),
    ]);
    const a = analyze(screen(p));
    expect(ids(a.roots)).toEqual(['list']);
    expect(ids(a.byId.get('list')!.children)).toEqual(['card1']);
    expect(ids(a.byId.get('card1')!.children)).toEqual(['img1', 'txt1', 'btn1']);
    expect(ids(a.byId.get('btn1')!.children)).toEqual(['ico']); // button can hold an icon
  });

  it('breaks equal-box ties: the element behind (lower z) is the parent', () => {
    const p = project([el('card', 'front', 10, 10, 100, 100, { zIndex: 5 }), el('rect', 'back', 10, 10, 100, 100, { zIndex: 1 })]);
    const a = analyze(screen(p));
    expect(ids(a.roots)).toEqual(['back']);
    expect(ids(a.byId.get('back')!.children)).toEqual(['front']);
  });

  it('allows 4px tolerance but not more', () => {
    const p = project([el('card', 'c', 20, 20, 200, 100), el('text', 'in', 17, 30, 50, 20), el('text', 'out', 14, 60, 50, 20)]);
    const a = analyze(screen(p));
    expect(ids(a.byId.get('c')!.children)).toEqual(['in']);
    expect(a.byId.get('out')!.parent).toBeNull();
  });

  it('non-container types never become parents', () => {
    const p = project([el('paragraph', 'para', 0, 0, 300, 300, { text: 'x' }), el('text', 't', 10, 10, 50, 20)]);
    expect(ids(analyze(screen(p)).roots)).toEqual(['para', 't']);
  });

  it('excludes elements fully outside the frame but keeps sticky notes beside it', () => {
    const p = project([el('rect', 'gone', 500, 0, 50, 50), el('sticky-note', 's', 500, 100, 100, 100, { text: 'general' })]);
    const a = analyze(screen(p));
    expect(a.offFrame.map((e) => e.id)).toEqual(['gone']);
    expect(a.stickies).toHaveLength(1);
    expect(a.stickies[0].target).toBeNull();
  });

  it('uses rotated bounding boxes', () => {
    const b = aabb({ x: 0, y: 0, w: 100, h: 20, rotation: 90 });
    expect(b.w).toBeCloseTo(20);
    expect(b.h).toBeCloseTo(100);
    expect(b.x).toBeCloseTo(40);
  });
});

describe('reading order', () => {
  const box = (x: number, y: number, w: number, h: number) => ({ id: `${x},${y}`, b: { x, y, w, h } });
  const order = (items: ReturnType<typeof box>[]) => groupRows(items, (i) => i.b).map((r) => r.map((i) => i.id));

  it('groups items with small y offsets into one row, ordered left to right', () => {
    const rows = order([box(200, 103, 80, 40), box(20, 100, 80, 40), box(110, 98, 80, 44)]);
    expect(rows).toEqual([['20,100', '110,98', '200,103']]);
  });

  it('groups a tall image with a short label beside it', () => {
    expect(order([box(200, 140, 100, 20), box(0, 100, 180, 120)])).toEqual([['0,100', '200,140']]);
  });

  it('keeps two close rows apart', () => {
    expect(order([box(100, 0, 80, 40), box(0, 44, 80, 40), box(0, 0, 80, 40)])).toEqual([['0,0', '100,0'], ['0,44']]);
  });

  it('half-overlap is the boundary', () => {
    expect(order([box(0, 0, 80, 40), box(100, 20, 80, 40)])).toEqual([['0,0', '100,20']]);
    expect(order([box(0, 0, 80, 40), box(100, 21, 80, 40)])).toEqual([['0,0'], ['100,21']]);
  });

  it('marks multi-item rows in the tree', () => {
    const a = analyze(screen(landing()));
    const logo = a.byId.get('logo')!;
    expect(logo.rowStart?.map((n) => n.el.id)).toEqual(['logo', 'menu']);
  });
});

describe('position words', () => {
  const f = { width: 390, height: 844 };
  it('describes coarse positions', () => {
    expect(describePosition({ x: 0, y: 64, w: 390, h: 260 }, f)).toBe('top, full width');
    expect(describePosition({ x: 20, y: 740, w: 350, h: 52 }, f)).toBe('bottom-center'); // 350/390 < 90%
    expect(describePosition({ x: 120, y: 740, w: 150, h: 52 }, f)).toBe('bottom-center');
    expect(describePosition({ x: 16, y: 16, w: 32, h: 32 }, f)).toBe('top-left');
    expect(describePosition({ x: 150, y: 400, w: 90, h: 40 }, f)).toBe('center');
    expect(describePosition({ x: 0, y: 0, w: 390, h: 844 }, f)).toBe('fills frame');
  });
});

describe('asset filenames', () => {
  it('sanitizes names', () => {
    expect(sanitizeFilename('Hero Photo.JPG', 'image/jpeg')).toBe('hero-photo.jpg');
    expect(sanitizeFilename('héro photo!!.png', 'image/png')).toBe('hero-photo.png');
    expect(sanitizeFilename('my.photo_v2 (final).jpeg', 'image/jpeg')).toBe('my-photo-v2-final.jpg');
    expect(sanitizeFilename('', 'image/webp')).toBe('image.webp');
    expect(sanitizeFilename('???.svg', 'image/svg+xml')).toBe('image.svg');
    expect(sanitizeFilename('a'.repeat(100) + '.png', 'image/png')).toBe('a'.repeat(60) + '.png');
  });

  it('dedupes case-insensitively with numeric suffixes', () => {
    const taken: string[] = [];
    const add = (n: string, m: string) => {
      const name = uniqueFilename(sanitizeFilename(n, m), taken);
      taken.push(name);
      return name;
    };
    expect(add('Hero Photo.JPG', 'image/jpeg')).toBe('hero-photo.jpg');
    expect(add('hero-photo.jpg', 'image/jpeg')).toBe('hero-photo-2.jpg');
    expect(add('HERO_PHOTO.jpg', 'image/jpeg')).toBe('hero-photo-3.jpg');
    expect(add('héro photo!!.png', 'image/png')).toBe('hero-photo.png');
    expect(add('', 'image/png')).toBe('image.png');
    expect(add('', 'image/png')).toBe('image-2.png');
  });

  it('exports only used assets and re-dedupes defensively', () => {
    const assets = [
      { ...heroAsset, id: 'a1', filename: 'Same.jpg' },
      { ...heroAsset, id: 'a2', filename: 'same.jpg' },
      { ...heroAsset, id: 'a3', filename: 'unused.jpg' },
    ];
    const paths = exportAssetPaths(assets, new Set(['a1', 'a2']));
    expect([...paths.entries()]).toEqual([
      ['a1', 'assets/same.jpg'],
      ['a2', 'assets/same-2.jpg'],
    ]);
  });
});

describe('behavior serialization', () => {
  const s = (b: Partial<Behavior> & Pick<Behavior, 'trigger' | 'effect'>, resolve?: (id: string) => string | undefined) =>
    serializeBehavior(beh(b), { element: resolve, page: (id) => (id === 'pg2' ? '"Trail list"' : undefined) });

  it('formats presets with params', () => {
    expect(s({ trigger: 'load', effect: 'fade-in', params: { durationMs: 300, delayMs: 200 } })).toBe('on load → fade in (300ms, delay 200ms)');
    expect(s({ trigger: 'load', effect: 'fade-in', params: { durationMs: 300, delayMs: 0 } })).toBe('on load → fade in (300ms)');
    expect(s({ trigger: 'hover', effect: 'hover-lift', params: { durationMs: 200 } })).toBe('on hover → hover lift (200ms)');
    expect(s({ trigger: 'scroll-into-view', effect: 'slide-in', params: { from: 'left', durationMs: 400, delayMs: 100 } })).toBe(
      'on scroll into view → slide in from left (400ms, delay 100ms)',
    );
    expect(s({ trigger: 'while-scrolling', effect: 'parallax', params: { speed: 'slow' } })).toBe('while scrolling → parallax (slow)');
    expect(s({ trigger: 'load', effect: 'autoplay-carousel', params: { intervalMs: 4000 } })).toBe('on load → auto-play carousel (every 4s)');
    expect(s({ trigger: 'click', effect: 'press-shrink', params: { durationMs: 120 } })).toBe('on click/tap → press shrink (120ms)');
    expect(s({ trigger: 'load', effect: 'loading-skeleton' })).toBe('on load → loading skeleton');
  });

  it('ignores params that do not belong to the effect', () => {
    expect(s({ trigger: 'hover', effect: 'hover-lift', params: { durationMs: 200, delayMs: 999, speed: 'fast' } })).toBe(
      'on hover → hover lift (200ms)',
    );
  });

  it('resolves targets', () => {
    const resolve = (id: string) => (id === 'm1' ? '"Sign up" (#7)' : undefined);
    expect(s({ trigger: 'click', effect: 'open-modal', params: { targetId: 'm1' } }, resolve)).toBe('on click/tap → open modal "Sign up" (#7)');
    expect(s({ trigger: 'click', effect: 'open-modal', params: { targetLabel: 'Login' } })).toBe('on click/tap → open modal "Login"');
    expect(s({ trigger: 'click', effect: 'navigate', params: { targetLabel: 'Pricing' } })).toBe('on click/tap → navigate to "Pricing"');
    expect(s({ trigger: 'click', effect: 'navigate', params: { targetPageId: 'pg2' } })).toBe('on click/tap → navigate to page "Trail list"');
    // a deleted page falls back to the typed destination
    expect(s({ trigger: 'click', effect: 'navigate', params: { targetPageId: 'gone', targetLabel: 'Old page' } })).toBe(
      'on click/tap → navigate to "Old page"',
    );
  });

  it('handles custom and mixed behaviors', () => {
    expect(s({ trigger: 'custom', effect: 'custom', description: 'Pulses gently every few seconds until tapped' })).toBe(
      'custom → "Pulses gently every few seconds until tapped"',
    );
    expect(s({ trigger: 'click', effect: 'custom', description: 'Shows confetti' })).toBe('on click/tap → "Shows confetti"');
    expect(s({ trigger: 'hover', effect: 'hover-lift', params: { durationMs: 200 }, description: 'add a soft shadow' })).toBe(
      'on hover → hover lift (200ms) — "add a soft shadow"',
    );
    expect(s({ trigger: 'custom', effect: 'fade-in', params: { durationMs: 300 }, description: 'after video ends' })).toBe(
      'custom trigger → fade in (300ms) — "after video ends"',
    );
    expect(s({ trigger: 'custom', effect: 'custom', description: 'say "hi"\n twice' })).toBe('custom → "say \\"hi\\" twice"');
  });
});

describe('sticky notes', () => {
  it('attaches to containing element, nearest element, or general', () => {
    const p = project([
      el('card', 'card', 20, 100, 350, 200),
      el('button', 'btn', 20, 600, 160, 48, { text: 'Go' }),
      el('sticky-note', 'inside', 200, 150, 120, 80, { text: 'in card' }),
      el('sticky-note', 'near', 190, 560, 100, 60, { text: 'near button' }),
      el('sticky-note', 'far', 600, 400, 100, 60, { text: 'far away' }),
    ]);
    const a = analyze(screen(p));
    const target = (id: string) => a.stickies.find((s) => s.el.id === id)!.target?.el.id ?? null;
    expect(target('inside')).toBe('card');
    expect(target('near')).toBe('btn');
    expect(target('far')).toBeNull();
  });
});

describe('spec.md', () => {
  it('renders the landing fixture', () => {
    const { markdown, warnings } = buildSpec(landing());
    expect(warnings).toEqual([]);
    expect(markdown).toMatchSnapshot();
  });

  it('includes the key lines an implementer needs', () => {
    const { markdown } = buildSpec(landing());
    expect(markdown).toContain("This is a UI wireframe. Use wireframe.png for visual layout");
    expect(markdown).toContain('- Style: Modern + Minimalist');
    expect(markdown).toContain('- #4 Image "Hero photo" (top, full width, 390×260 @ 0,64)');
    expect(markdown).toContain('  asset: assets/hero-mountains.jpg (use-as-is, original 2400×1600)');
    expect(markdown).toContain('  behavior: while scrolling → parallax (slow)');
    expect(markdown).toContain('- #7 Button "Get Started" (bottom-center, 350×52 @ 20,740)');
    expect(markdown).toContain('  behavior: on load → fade in (300ms, delay 200ms)');
    expect(markdown).toContain('  behavior: custom → "Pulses gently every few seconds until tapped"');
    expect(markdown).toContain('  sticky note: "Primary CTA, make it pop"');
    expect(markdown).toContain('- #7 Button "Get Started": on hover → hover lift (200ms)');
  });

  it('marks reference-only images and counts freehand strokes', () => {
    const p = project(
      [
        el('image', 'ref', 0, 0, 390, 260, { assetId: 'a_mood' }),
        el('freehand', 'f1', 300, 20, 60, 30, { points: [0, 0, 1, 1] }),
        el('freehand', 'f2', 20, 600, 100, 50, { points: [0, 0, 1, 1] }),
      ],
      { assets: [moodAsset, heroAsset] },
    );
    const { markdown, assetPaths } = buildSpec(p);
    expect(markdown).toContain('asset: assets/moodboard.png (reference-only');
    expect(markdown).toContain('- 2 freehand strokes.');
    expect(markdown).toContain('stroke 1: top-right, 60×30 @ 300,20, over #1 Image');
    expect([...assetPaths.values()]).toEqual(['assets/moodboard.png']); // unused hero not exported
  });

  it('flags untouched placeholder copy so the AI writes real copy', () => {
    const p = project([el('heading', 'h', 20, 100, 320, 40, { text: 'Heading' }), el('button', 'b', 20, 200, 160, 48, { text: 'Sign up' })]);
    const { markdown } = buildSpec(p);
    expect(markdown).toContain('- #1 Heading "Heading" (top-center, 320×40 @ 20,100)\n  copy: placeholder');
    expect(markdown.match(/copy: placeholder/g)).toHaveLength(1);
  });

  it('design.json references assets by path and includes refs', () => {
    const p = landing();
    const spec = buildSpec(p);
    const json = buildDesignJson(p, spec);
    expect(json.project.assets[0]).toMatchObject({ filename: 'hero-mountains.jpg', path: 'assets/hero-mountains.jpg' });
    expect(json.pages[0].refs.cta).toBe(7);
    expect(json.pages[0].image).toBe('wireframe.png');
    expect(JSON.stringify(json)).not.toContain('blob:');
  });
});
