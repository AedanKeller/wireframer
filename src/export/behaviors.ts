import { EFFECT_INFO } from '../model/defaults';
import type { Behavior, Trigger } from '../model/types';

const TRIGGER_PHRASE: Record<Trigger, string> = {
  load: 'on load',
  hover: 'on hover',
  click: 'on click/tap',
  'scroll-into-view': 'on scroll into view',
  'while-scrolling': 'while scrolling',
  custom: 'custom',
};

function ms(n: number) {
  return n >= 1000 && n % 100 === 0 ? `${n / 1000}s` : `${n}ms`;
}

const q = (s: string) => `"${s.replace(/\s+/g, ' ').trim().replace(/"/g, '\\"')}"`;

/**
 * Turn ids in behavior params into readable references:
 * element → `"Sign up" (#7)`, page → `"Trail list"`.
 */
export interface Resolvers {
  element?: (id: string) => string | undefined;
  page?: (id: string) => string | undefined;
}

function effectPhrase(b: Behavior, resolve: Resolvers): string {
  const p = b.params;
  switch (b.effect) {
    case 'fade-in':
      return 'fade in';
    case 'slide-in':
      return `slide in from ${p.from ?? 'bottom'}`;
    case 'scale-pop':
      return 'scale/pop in';
    case 'hover-lift':
      return 'hover lift';
    case 'press-shrink':
      return 'press shrink';
    case 'parallax':
      return 'parallax';
    case 'autoplay-carousel':
      return 'auto-play carousel';
    case 'open-modal': {
      const t = (p.targetId && resolve.element?.(p.targetId)) || (p.targetLabel ? q(p.targetLabel) : '');
      return t ? `open modal ${t}` : 'open modal';
    }
    case 'navigate': {
      const page = p.targetPageId && resolve.page?.(p.targetPageId);
      if (page) return `navigate to page ${page}`;
      return p.targetLabel?.trim() ? `navigate to ${q(p.targetLabel)}` : 'navigate';
    }
    case 'expand-collapse':
      return 'expand/collapse';
    case 'loading-skeleton':
      return 'loading skeleton';
    case 'custom':
      return '';
  }
}

function paramList(b: Behavior): string[] {
  const keys = EFFECT_INFO[b.effect].params;
  const p = b.params;
  const out: string[] = [];
  if (keys.includes('speed') && p.speed) out.push(p.speed);
  if (keys.includes('durationMs') && p.durationMs) out.push(ms(p.durationMs));
  if (keys.includes('delayMs') && p.delayMs) out.push(`delay ${ms(p.delayMs)}`);
  if (keys.includes('intervalMs') && p.intervalMs) out.push(`every ${ms(p.intervalMs)}`);
  return out;
}

/**
 * One-line, implementation-ready description of a behavior.
 *   on hover → hover lift (200ms)
 *   on load → fade in (300ms, delay 200ms) — "only first visit"
 *   custom → "Pulses gently every few seconds until tapped"
 */
export function serializeBehavior(b: Behavior, resolve: Resolvers = {}): string {
  const desc = b.description.trim();
  const trigger = TRIGGER_PHRASE[b.trigger];
  if (b.effect === 'custom') {
    if (!desc) return `${trigger} → (custom behavior, no description)`;
    return `${trigger} → ${q(desc)}`;
  }
  const params = paramList(b);
  let s = `${b.trigger === 'custom' ? 'custom trigger' : trigger} → ${effectPhrase(b, resolve)}`;
  if (params.length) s += ` (${params.join(', ')})`;
  if (desc) s += ` — ${q(desc)}`;
  return s;
}
