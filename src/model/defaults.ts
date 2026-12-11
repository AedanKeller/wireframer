import type {
  Behavior,
  Effect,
  ElementType,
  Frame,
  FramePreset,
  Page,
  Project,
  StylePreset,
  Trigger,
  WElement,
} from './types';

export function newId(prefix = 'e'): string {
  const rnd =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${rnd}`;
}

export const FRAME_PRESETS: Record<Exclude<FramePreset, 'custom'>, { width: number; height: number; label: string }> = {
  phone: { width: 390, height: 844, label: 'Phone' },
  tablet: { width: 820, height: 1180, label: 'Tablet' },
  desktop: { width: 1440, height: 900, label: 'Desktop' },
};

export function frameFromPreset(preset: FramePreset, custom?: { width: number; height: number }): Frame {
  if (preset === 'custom') return { preset, width: custom?.width ?? 600, height: custom?.height ?? 800 };
  const p = FRAME_PRESETS[preset];
  return { preset, width: p.width, height: p.height };
}

export const TYPE_NAMES: Record<ElementType, string> = {
  rect: 'Rectangle',
  ellipse: 'Ellipse',
  line: 'Line',
  arrow: 'Arrow',
  text: 'Text',
  freehand: 'Freehand',
  'sticky-note': 'Sticky note',
  image: 'Image',
  button: 'Button',
  input: 'Input',
  icon: 'Icon',
  navbar: 'Navbar',
  tabbar: 'Tab bar',
  card: 'Card',
  'list-item': 'List item',
  toggle: 'Toggle',
  checkbox: 'Checkbox',
  dropdown: 'Dropdown',
  heading: 'Heading',
  paragraph: 'Paragraph',
  carousel: 'Carousel',
  modal: 'Modal',
};

/** Types whose visible content is `text` (edited by double-click on canvas). */
export const TEXT_TYPES: ReadonlySet<ElementType> = new Set<ElementType>([
  'text',
  'heading',
  'paragraph',
  'button',
  'input',
  'dropdown',
  'sticky-note',
  'list-item',
  'checkbox',
]);

/** Types that may be parents in the exported element tree. */
export const CONTAINER_TYPES: ReadonlySet<ElementType> = new Set<ElementType>([
  'rect',
  'ellipse',
  'card',
  'modal',
  'navbar',
  'tabbar',
  'list-item',
  'carousel',
  'image',
  'input',
  'button',
]);

export const FONT_SIZE_TYPES: ReadonlySet<ElementType> = new Set<ElementType>(['text', 'heading', 'paragraph']);

type ComponentDefaults = Partial<WElement> & { w: number; h: number };

/** Default size and props when an element of this type is placed. */
export const ELEMENT_DEFAULTS: Record<ElementType, ComponentDefaults> = {
  rect: { w: 160, h: 120 },
  ellipse: { w: 120, h: 120 },
  line: { w: 120, h: 0, points: [0, 0, 1, 0], strokeWidth: 2 },
  arrow: { w: 120, h: 0, points: [0, 0, 1, 0], strokeWidth: 2 },
  text: { w: 200, h: 32, text: 'Text', fontSize: 16 },
  freehand: { w: 0, h: 0, points: [], strokeWidth: 2 },
  'sticky-note': { w: 180, h: 140, text: 'Note…' },
  image: { w: 200, h: 150, lockAspect: true },
  button: { w: 160, h: 48, text: 'Button' },
  input: { w: 320, h: 48, text: 'Placeholder' },
  icon: { w: 32, h: 32, iconHint: '' },
  navbar: { w: 390, h: 64 },
  tabbar: { w: 390, h: 72, tabCount: 4 },
  card: { w: 320, h: 200 },
  'list-item': { w: 350, h: 64, text: 'List item' },
  toggle: { w: 52, h: 32, checked: true },
  checkbox: { w: 200, h: 24, text: 'Checkbox label', checked: false },
  dropdown: { w: 240, h: 48, text: 'Select…' },
  heading: { w: 320, h: 40, text: 'Heading', fontSize: 28 },
  paragraph: { w: 320, h: 72, text: 'Paragraph text that describes something in a sentence or two.', fontSize: 14 },
  carousel: { w: 350, h: 220, slideCount: 3 },
  modal: { w: 320, h: 360 },
};

/** Components that should span the full frame width when placed. */
export const FULL_WIDTH_TYPES: ReadonlySet<ElementType> = new Set<ElementType>(['navbar', 'tabbar']);

export function makeElement(type: ElementType, at: { x: number; y: number }, zIndex: number): WElement {
  const d = ELEMENT_DEFAULTS[type];
  const { w, h, points, ...rest } = d;
  return {
    id: newId(),
    type,
    x: at.x,
    y: at.y,
    w,
    h,
    rotation: 0,
    zIndex,
    label: '',
    note: '',
    behaviors: [],
    ...rest,
    ...(points ? { points: [...points] } : {}),
  };
}

// ---------------- behaviors ----------------

export const TRIGGER_LABELS: Record<Trigger, string> = {
  load: 'On load',
  hover: 'On hover',
  click: 'On click/tap',
  'scroll-into-view': 'On scroll into view',
  'while-scrolling': 'While scrolling',
  custom: 'Custom trigger',
};

export type ParamKey = 'durationMs' | 'delayMs' | 'from' | 'speed' | 'intervalMs' | 'targetId' | 'targetPageId' | 'targetLabel';

export interface EffectInfo {
  label: string;
  params: ParamKey[];
  defaults: Behavior['params'];
  /** Natural default trigger when this effect is picked. */
  trigger?: Trigger;
}

export const EFFECT_INFO: Record<Effect, EffectInfo> = {
  'fade-in': { label: 'Fade in', params: ['durationMs', 'delayMs'], defaults: { durationMs: 300, delayMs: 0 }, trigger: 'load' },
  'slide-in': {
    label: 'Slide in',
    params: ['from', 'durationMs', 'delayMs'],
    defaults: { from: 'bottom', durationMs: 400, delayMs: 0 },
    trigger: 'scroll-into-view',
  },
  'scale-pop': { label: 'Scale / pop', params: ['durationMs', 'delayMs'], defaults: { durationMs: 250, delayMs: 0 }, trigger: 'load' },
  'hover-lift': { label: 'Hover lift', params: ['durationMs'], defaults: { durationMs: 200 }, trigger: 'hover' },
  'press-shrink': { label: 'Press shrink', params: ['durationMs'], defaults: { durationMs: 120 }, trigger: 'click' },
  parallax: { label: 'Parallax', params: ['speed'], defaults: { speed: 'slow' }, trigger: 'while-scrolling' },
  'autoplay-carousel': { label: 'Auto-play carousel', params: ['intervalMs'], defaults: { intervalMs: 4000 }, trigger: 'load' },
  'open-modal': { label: 'Open modal', params: ['targetId'], defaults: {}, trigger: 'click' },
  navigate: { label: 'Navigate to', params: ['targetPageId', 'targetLabel'], defaults: { targetLabel: '' }, trigger: 'click' },
  'expand-collapse': { label: 'Expand / collapse', params: ['durationMs'], defaults: { durationMs: 250 }, trigger: 'click' },
  'loading-skeleton': { label: 'Loading skeleton', params: [], defaults: {}, trigger: 'load' },
  custom: { label: 'Custom (describe)', params: [], defaults: {} },
};

export function makeBehavior(effect: Effect = 'hover-lift', trigger?: Trigger): Behavior {
  const info = EFFECT_INFO[effect];
  return {
    id: newId('b'),
    trigger: trigger ?? info.trigger ?? 'custom',
    effect,
    params: { ...info.defaults },
    description: '',
  };
}

// ---------------- theme / project ----------------

export const STYLE_LABELS: Record<StylePreset, string> = {
  tech: 'Tech',
  modern: 'Modern',
  minimalist: 'Minimalist',
  playful: 'Playful',
  corporate: 'Corporate',
  editorial: 'Editorial',
  luxury: 'Luxury',
  retro: 'Retro',
};

export function newPage(name: string): Page {
  return { id: newId('pg'), name, elements: [] };
}

/** "Page 2", "Page 3", … not already used. */
export function nextPageName(pages: Page[]): string {
  const names = new Set(pages.map((p) => p.name.toLowerCase()));
  for (let i = pages.length + 1; ; i++) if (!names.has(`page ${i}`)) return `Page ${i}`;
}

export function newProject(name = 'Untitled wireframe'): Project {
  const now = Date.now();
  return {
    version: 2,
    id: newId('p'),
    name,
    theme: { styles: [], vibe: '' },
    frame: frameFromPreset('phone'),
    pages: [newPage('Home')],
    assets: [],
    createdAt: now,
    updatedAt: now,
  };
}

/** True when the element still shows the palette's default copy. */
export function hasPlaceholderText(el: WElement): boolean {
  const d = ELEMENT_DEFAULTS[el.type].text;
  return !!d && el.text === d;
}

export function displayName(el: WElement): string {
  return (el.label || el.text || '').trim();
}
