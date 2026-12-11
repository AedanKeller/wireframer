import { frameFromPreset } from '../../model/defaults';
import type { Asset, Behavior, ElementType, Page, Project, WElement } from '../../model/types';

let z = 0;
let bid = 0;

export function el(type: ElementType, id: string, x: number, y: number, w: number, h: number, extra: Partial<WElement> = {}): WElement {
  return { id, type, x, y, w, h, rotation: 0, zIndex: ++z, label: '', note: '', behaviors: [], ...extra };
}

export function beh(partial: Partial<Behavior> & Pick<Behavior, 'trigger' | 'effect'>): Behavior {
  return { id: `b${++bid}`, params: {}, description: '', ...partial };
}

export function page(id: string, name: string, elements: WElement[]): Page {
  return { id, name, elements };
}

/** Single-page project (pass `pages` in `extra` for several). */
export function project(elements: WElement[], extra: Partial<Project> = {}): Project {
  return {
    version: 2,
    id: 'p1',
    name: 'Fixture',
    theme: { styles: [], vibe: '' },
    frame: frameFromPreset('phone'),
    kind: 'ui',
    fidelity: 'exact',
    pages: [page('pg1', 'Home', elements)],
    assets: [],
    createdAt: 0,
    updatedAt: 0,
    ...extra,
  };
}

export const heroAsset: Asset = {
  id: 'a_hero',
  filename: 'hero-mountains.jpg',
  mimeType: 'image/jpeg',
  width: 2400,
  height: 1600,
  role: 'use-as-is',
};
export const moodAsset: Asset = {
  id: 'a_mood',
  filename: 'moodboard.png',
  mimeType: 'image/png',
  width: 1200,
  height: 800,
  role: 'reference-only',
};

/** The "Done when" landing screen. */
export function landing(): Project {
  z = 0;
  return project(
    [
      el('navbar', 'nav', 0, 0, 390, 64, { label: 'Top bar' }),
      el('icon', 'logo', 16, 16, 32, 32, { label: 'Logo', iconHint: 'mountain' }),
      el('icon', 'menu', 342, 16, 32, 32, { label: 'Menu', iconHint: 'menu' }),
      el('image', 'hero', 0, 64, 390, 260, {
        label: 'Hero photo',
        assetId: 'a_hero',
        lockAspect: true,
        behaviors: [beh({ trigger: 'while-scrolling', effect: 'parallax', params: { speed: 'slow' } })],
      }),
      el('heading', 'title', 20, 348, 350, 40, { text: 'Find your trail', fontSize: 32 }),
      el('paragraph', 'sub', 20, 400, 350, 60, { text: 'Curated hikes for every level.', fontSize: 16 }),
      el('button', 'cta', 20, 740, 350, 52, {
        text: 'Get Started',
        behaviors: [
          beh({ trigger: 'load', effect: 'fade-in', params: { durationMs: 300, delayMs: 200 } }),
          beh({ trigger: 'hover', effect: 'hover-lift', params: { durationMs: 200 } }),
          beh({ trigger: 'custom', effect: 'custom', description: 'Pulses gently every few seconds until tapped' }),
        ],
      }),
      el('sticky-note', 'n1', 420, 740, 160, 100, { text: 'Primary CTA, make it pop' }),
    ],
    {
      name: 'Trail landing',
      assets: [heroAsset],
      theme: { styles: ['modern', 'minimalist'], primaryColor: '#1f6f50', mode: 'light', fontVibe: 'sans', vibe: 'Calm, airy, outdoorsy' },
    },
  );
}

/** First page as an analyzable screen. */
export function screen(p: Project) {
  return { frame: p.frame, elements: p.pages[0].elements };
}
