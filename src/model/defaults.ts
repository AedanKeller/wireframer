import type {
  Behavior,
  Effect,
  ElementType,
  Frame,
  FramePreset,
  Page,
  Project,
  ProjectKind,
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
  letter: { width: 816, height: 1056, label: 'US Letter' },
  a4: { width: 794, height: 1123, label: 'A4' },
  'slide-16x9': { width: 1280, height: 720, label: 'Slide 16:9' },
  'slide-4x3': { width: 1024, height: 768, label: 'Slide 4:3' },
};

export interface KindInfo {
  label: string;
  /** What one page of the project is called. */
  unit: 'page' | 'slide';
  presets: Exclude<FramePreset, 'custom'>[];
  defaultPreset: Exclude<FramePreset, 'custom'>;
  /** Content inset used when placing elements (px). */
  margin: number;
  firstPageName: string;
}

export const KIND_INFO: Record<ProjectKind, KindInfo> = {
  ui: { label: 'Website / app', unit: 'page', presets: ['phone', 'tablet', 'desktop'], defaultPreset: 'phone', margin: 0, firstPageName: 'Home' },
  document: { label: 'Document', unit: 'page', presets: ['letter', 'a4'], defaultPreset: 'letter', margin: 72, firstPageName: 'Page 1' },
  presentation: {
    label: 'Presentation',
    unit: 'slide',
    presets: ['slide-16x9', 'slide-4x3'],
    defaultPreset: 'slide-16x9',
    margin: 64,
    firstPageName: 'Title slide',
  },
};

/** "page" / "slide", optionally capitalized. */
export function unitName(kind: ProjectKind, capital = false): string {
  const u = KIND_INFO[kind].unit;
  return capital ? u[0].toUpperCase() + u.slice(1) : u;
}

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
  search: 'Search bar',
  textarea: 'Text area',
  radio: 'Radio button',
  slider: 'Slider',
  stepper: 'Stepper',
  segmented: 'Segmented control',
  'date-picker': 'Date picker',
  'file-upload': 'File upload',
  fab: 'Floating action button',
  link: 'Link',
  tabs: 'Tabs',
  breadcrumb: 'Breadcrumb',
  pagination: 'Pagination',
  menu: 'Menu',
  sidebar: 'Sidebar',
  footer: 'Footer',
  'bottom-sheet': 'Bottom sheet',
  divider: 'Divider',
  accordion: 'Accordion',
  avatar: 'Avatar',
  badge: 'Badge',
  chip: 'Chip / tag',
  logo: 'Logo',
  'image-placeholder': 'Image placeholder',
  video: 'Video',
  map: 'Map',
  chart: 'Chart',
  table: 'Table',
  progress: 'Progress bar',
  spinner: 'Spinner',
  rating: 'Rating',
  alert: 'Alert banner',
  toast: 'Toast',
  tooltip: 'Tooltip',
  skeleton: 'Loading skeleton',
  'bullet-list': 'Bulleted list',
  'numbered-list': 'Numbered list',
  quote: 'Quote',
  caption: 'Caption',
  stat: 'Big number',
  'code-block': 'Code block',
  toc: 'Table of contents',
  'page-header': 'Page header',
  'page-footer': 'Page footer',
  'page-number': 'Page number',
};

/** Short names for the palette tiles. */
export const PALETTE_NAMES: Partial<Record<ElementType, string>> = {
  fab: 'FAB',
  segmented: 'Segmented',
  'image-placeholder': 'Image box',
  skeleton: 'Skeleton',
  'bottom-sheet': 'Bottom sheet',
  radio: 'Radio',
  alert: 'Alert',
  progress: 'Progress',
  chip: 'Chip / tag',
  toc: 'Contents',
  'page-number': 'Page #',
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
  'search',
  'textarea',
  'radio',
  'date-picker',
  'file-upload',
  'link',
  'badge',
  'chip',
  'logo',
  'alert',
  'toast',
  'tooltip',
  'quote',
  'caption',
  'stat',
  'code-block',
  'page-header',
  'page-footer',
  'page-number',
]);

/** Types whose content is a list of entries (`items`), edited one per line. */
export const ITEM_TYPES: ReadonlySet<ElementType> = new Set<ElementType>([
  'tabs',
  'segmented',
  'breadcrumb',
  'menu',
  'sidebar',
  'accordion',
  'table',
  'bullet-list',
  'numbered-list',
  'toc',
]);

/** Item types with a selected / expanded entry. */
export const SELECTABLE_TYPES: ReadonlySet<ElementType> = new Set<ElementType>(['tabs', 'segmented', 'sidebar', 'accordion']);

/** Variant choices per type (first is the default). */
export const VARIANTS: Partial<Record<ElementType, string[]>> = {
  button: ['primary', 'secondary', 'outline', 'text', 'destructive'],
  chart: ['bar', 'line', 'pie'],
  alert: ['info', 'success', 'warning', 'error'],
};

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
  'sidebar',
  'footer',
  'bottom-sheet',
  'menu',
  'alert',
  'toast',
  'image-placeholder',
  'map',
]);

export const FONT_SIZE_TYPES: ReadonlySet<ElementType> = new Set<ElementType>([
  'text',
  'heading',
  'paragraph',
  'bullet-list',
  'numbered-list',
  'quote',
  'caption',
  'stat',
]);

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
  search: { w: 350, h: 44, text: 'Search…' },
  textarea: { w: 320, h: 120, text: 'Write a message…' },
  radio: { w: 200, h: 24, text: 'Radio option', checked: true },
  slider: { w: 300, h: 32, value: 50 },
  stepper: { w: 128, h: 40, value: 1 },
  segmented: { w: 320, h: 36, items: ['Day', 'Week', 'Month'], selectedIndex: 0 },
  'date-picker': { w: 240, h: 48, text: 'Select date' },
  'file-upload': { w: 320, h: 120, text: 'Drop files here or browse' },
  fab: { w: 56, h: 56, iconHint: 'add' },
  link: { w: 120, h: 20, text: 'Learn more' },
  tabs: { w: 390, h: 48, items: ['Tab one', 'Tab two', 'Tab three'], selectedIndex: 0 },
  breadcrumb: { w: 300, h: 20, items: ['Home', 'Category', 'Current page'] },
  pagination: { w: 240, h: 36, value: 1, count: 5 },
  menu: { w: 200, h: 168, items: ['Edit', 'Duplicate', 'Share', 'Delete'] },
  sidebar: { w: 240, h: 600, items: ['Dashboard', 'Projects', 'Messages', 'Settings'], selectedIndex: 0 },
  footer: { w: 390, h: 120 },
  'bottom-sheet': { w: 390, h: 320 },
  divider: { w: 350, h: 8 },
  accordion: { w: 350, h: 176, items: ['Question one', 'Question two', 'Question three'], selectedIndex: 0 },
  avatar: { w: 48, h: 48 },
  badge: { w: 48, h: 22, text: 'New' },
  chip: { w: 88, h: 32, text: 'Chip' },
  logo: { w: 112, h: 32, text: 'Logo' },
  'image-placeholder': { w: 350, h: 200 },
  video: { w: 350, h: 200 },
  map: { w: 350, h: 220 },
  chart: { w: 350, h: 200, variant: 'bar' },
  table: { w: 350, h: 200, items: ['Name', 'Date', 'Status'], rows: 4, cols: 3 },
  progress: { w: 300, h: 8, value: 60 },
  spinner: { w: 32, h: 32 },
  rating: { w: 120, h: 24, value: 4, count: 5 },
  alert: { w: 350, h: 64, text: 'Heads up! Something needs your attention.', variant: 'info' },
  toast: { w: 320, h: 48, text: 'Saved successfully' },
  tooltip: { w: 160, h: 40, text: 'Tooltip text' },
  skeleton: { w: 350, h: 88 },
  'bullet-list': { w: 320, h: 96, items: ['First point', 'Second point', 'Third point'], fontSize: 16 },
  'numbered-list': { w: 320, h: 96, items: ['First step', 'Second step', 'Third step'], fontSize: 16 },
  quote: { w: 320, h: 80, text: 'A memorable quote or key takeaway goes here.', fontSize: 20 },
  caption: { w: 320, h: 20, text: 'Figure 1. Caption text', fontSize: 12 },
  stat: { w: 220, h: 104, text: '42%\nof readers come back', fontSize: 48 },
  'code-block': { w: 320, h: 120, text: 'function hello() {\n  return "world";\n}' },
  toc: { w: 320, h: 160, items: ['Introduction', 'Background', 'Findings', 'Next steps'] },
  'page-header': { w: 390, h: 28, text: 'Document title' },
  'page-footer': { w: 390, h: 28, text: 'Company name · Confidential' },
  'page-number': { w: 48, h: 20, text: '1' },
};

/** Components that should span the full frame width when placed. */
export const FULL_WIDTH_TYPES: ReadonlySet<ElementType> = new Set<ElementType>(['navbar', 'tabbar', 'tabs', 'footer', 'bottom-sheet']);

export function makeElement(type: ElementType, at: { x: number; y: number }, zIndex: number): WElement {
  const d = ELEMENT_DEFAULTS[type];
  const { w, h, points, items, ...rest } = d;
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
    ...(items ? { items: [...items] } : {}),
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
export function nextPageName(pages: Page[], unit: 'page' | 'slide' = 'page'): string {
  const names = new Set(pages.map((p) => p.name.toLowerCase()));
  const Unit = unit === 'slide' ? 'Slide' : 'Page';
  for (let i = pages.length + 1; ; i++) if (!names.has(`${unit} ${i}`)) return `${Unit} ${i}`;
}

export function newProject(name = 'Untitled wireframe', kind: ProjectKind = 'ui'): Project {
  const now = Date.now();
  const k = KIND_INFO[kind];
  return {
    version: 2,
    id: newId('p'),
    name,
    theme: { styles: [], vibe: '' },
    frame: frameFromPreset(k.defaultPreset),
    kind,
    fidelity: 'exact',
    pages: [newPage(k.firstPageName)],
    assets: [],
    createdAt: now,
    updatedAt: now,
  };
}

/** True when the element still shows the palette's default copy. */
export function hasPlaceholderText(el: WElement): boolean {
  const d = ELEMENT_DEFAULTS[el.type];
  if (d.text && el.text === d.text) return true;
  return !!d.items && !!el.items && el.items.join('\n') === d.items.join('\n');
}

export function displayName(el: WElement): string {
  return (el.label || el.text || '').trim();
}
