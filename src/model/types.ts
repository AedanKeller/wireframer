// Core data model. Everything here is plain JSON-serializable data
// (image blobs live separately in IndexedDB, keyed by asset id).

export type FramePreset = 'phone' | 'tablet' | 'desktop' | 'custom';

export interface Frame {
  preset: FramePreset;
  width: number;
  height: number;
}

export const SHAPE_TYPES = [
  'rect',
  'ellipse',
  'line',
  'arrow',
  'text',
  'freehand',
  'sticky-note',
  'image',
] as const;

export const COMPONENT_TYPES = [
  'button',
  'input',
  'icon',
  'navbar',
  'tabbar',
  'card',
  'list-item',
  'toggle',
  'checkbox',
  'dropdown',
  'heading',
  'paragraph',
  'carousel',
  'modal',
] as const;

export type ShapeType = (typeof SHAPE_TYPES)[number];
export type ComponentType = (typeof COMPONENT_TYPES)[number];
export type ElementType = ShapeType | ComponentType;

export interface WElement {
  id: string;
  type: ElementType;
  /** Frame coordinates (px of the target screen). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, clockwise, around the element center. */
  rotation: number;
  zIndex: number;
  /** Semantic name ("Hero photo", "Get Started"). */
  label: string;
  /** Free-text note for the implementer. */
  note: string;
  behaviors: Behavior[];

  // ---- type-specific props ----
  /** line / arrow / freehand: flat [x0,y0,x1,y1,...] normalized 0..1 in the element box. */
  points?: number[];
  strokeWidth?: number;
  /** Visible copy for text-bearing types. */
  text?: string;
  fontSize?: number;
  /** image */
  assetId?: string;
  lockAspect?: boolean;
  /** toggle / checkbox */
  checked?: boolean;
  /** carousel */
  slideCount?: number;
  /** tabbar */
  tabCount?: number;
  /** icon: what the icon depicts ("search", "menu") */
  iconHint?: string;
}

export type AssetRole = 'use-as-is' | 'reference-only';

export interface Asset {
  id: string;
  /** Sanitized and unique within the project. Used as assets/<filename>. */
  filename: string;
  mimeType: string;
  width: number;
  height: number;
  role: AssetRole;
}

export const TRIGGERS = ['load', 'hover', 'click', 'scroll-into-view', 'while-scrolling', 'custom'] as const;
export type Trigger = (typeof TRIGGERS)[number];

export const EFFECTS = [
  'fade-in',
  'slide-in',
  'scale-pop',
  'hover-lift',
  'press-shrink',
  'parallax',
  'autoplay-carousel',
  'open-modal',
  'navigate',
  'expand-collapse',
  'loading-skeleton',
  'custom',
] as const;
export type Effect = (typeof EFFECTS)[number];

export type SlideFrom = 'bottom' | 'top' | 'left' | 'right';
export type Speed = 'slow' | 'medium' | 'fast';

export interface BehaviorParams {
  durationMs?: number;
  delayMs?: number;
  from?: SlideFrom;
  speed?: Speed;
  intervalMs?: number;
  /** open-modal: id of the modal element */
  targetId?: string;
  /** navigate: id of a page in this project */
  targetPageId?: string;
  /** navigate: free-text destination (e.g. an external page); open-modal fallback when no element picked */
  targetLabel?: string;
}

export interface Behavior {
  id: string;
  trigger: Trigger;
  effect: Effect;
  params: BehaviorParams;
  /** Free text. Used alone (custom) or alongside a preset. */
  description: string;
}

export const STYLE_PRESETS = [
  'tech',
  'modern',
  'minimalist',
  'playful',
  'corporate',
  'editorial',
  'luxury',
  'retro',
] as const;
export type StylePreset = (typeof STYLE_PRESETS)[number];
export type ColorMode = 'light' | 'dark' | 'either';
export type FontVibe = 'sans' | 'serif' | 'mono' | 'rounded';

export interface Theme {
  styles: StylePreset[]; // at most 2
  primaryColor?: string;
  accentColor?: string;
  mode?: ColorMode;
  fontVibe?: FontVibe;
  vibe: string;
}

/** One screen of the project. All pages share the project's frame, theme and assets. */
export interface Page {
  id: string;
  name: string;
  elements: WElement[];
}

export interface Project {
  version: 2;
  id: string;
  name: string;
  theme: Theme;
  frame: Frame;
  /** In order; the first page is the start page. Always at least one. */
  pages: Page[];
  assets: Asset[];
  createdAt: number;
  updatedAt: number;
}
