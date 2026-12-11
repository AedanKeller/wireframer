import { FONT_SIZE_TYPES, FRAME_PRESETS, hasPlaceholderText, STYLE_LABELS, TEXT_TYPES, TYPE_NAMES } from '../model/defaults';
import type { Asset, Project, WElement } from '../model/types';
import { serializeBehavior } from './behaviors';
import { describePosition, fmtBox } from './position';
import { analyze, type Analysis, type TreeNode } from './tree';
import { exportAssetPaths } from './assets';

export const SPEC_INTRO =
  "This is a UI wireframe. Use wireframe.png for visual layout, this spec for structure, labels, behaviors, and style. Image files are in assets/. Use 'use-as-is' images directly at the given paths; treat 'reference-only' images as inspiration.";

export interface SpecResult {
  markdown: string;
  analysis: Analysis;
  /** element id → #n */
  refs: Map<string, number>;
  /** asset id → "assets/<file>" (only assets used inside the frame) */
  assetPaths: Map<string, string>;
  warnings: string[];
}

const NAME_MAX = 60;

function oneLine(s: string) {
  return s.replace(/\s+/g, ' ').trim();
}
function quote(s: string) {
  return `"${oneLine(s).replace(/"/g, '\\"')}"`;
}

/** Quoted name: label, else visible text (truncated). */
export function elementName(el: WElement): string {
  const raw = oneLine(el.label || el.text || '');
  if (!raw) return '';
  return raw.length > NAME_MAX ? raw.slice(0, NAME_MAX - 1) + '…' : raw;
}

/** `Button "Get Started"` */
export function elementTitle(el: WElement): string {
  const n = elementName(el);
  return n ? `${TYPE_NAMES[el.type]} ${quote(n)}` : TYPE_NAMES[el.type];
}

export function refTitle(node: TreeNode): string {
  return `#${node.ref} ${elementTitle(node.el)}`;
}

function themeSection(p: Project): string[] {
  const t = p.theme;
  const out = ['## Theme', ''];
  out.push(`- Style: ${t.styles.length ? t.styles.map((s) => STYLE_LABELS[s]).join(' + ') : 'not specified (choose a clean, modern default)'}`);
  out.push(`- Primary color: ${t.primaryColor ?? 'not set (pick one that fits the style)'}`);
  out.push(`- Accent color: ${t.accentColor ?? 'not set (pick one that fits the style)'}`);
  const mode = t.mode === 'light' ? 'light' : t.mode === 'dark' ? 'dark' : 'either (your choice)';
  out.push(`- Color mode: ${mode}`);
  const font =
    t.fontVibe === 'sans'
      ? 'sans-serif'
      : t.fontVibe === 'serif'
        ? 'serif'
        : t.fontVibe === 'mono'
          ? 'monospace'
          : t.fontVibe === 'rounded'
            ? 'rounded sans-serif'
            : 'not specified (match the style)';
  out.push(`- Font vibe: ${font}`);
  out.push(`- Vibe: ${t.vibe.trim() ? quote(t.vibe) : 'not specified'}`);
  out.push('');
  out.push('The wireframe is intentionally grayscale. Take colors, typography and mood from this section, not from wireframe.png.');
  return out;
}

function frameLine(p: Project): string {
  const f = p.frame;
  const kind = f.preset === 'custom' ? 'Custom' : FRAME_PRESETS[f.preset].label;
  const device = f.preset === 'phone' ? ' (mobile)' : f.preset === 'tablet' ? ' (tablet)' : f.preset === 'desktop' ? ' (desktop web)' : '';
  return `- ${kind}${device}, ${f.width}×${f.height} px`;
}

function propLines(el: WElement, a: Analysis, assets: Asset[], assetPaths: Map<string, string>): string[] {
  const out: string[] = [];
  if (TEXT_TYPES.has(el.type) && el.type !== 'sticky-note' && el.text?.trim()) {
    const full = oneLine(el.text);
    if ((el.label && full !== oneLine(el.label)) || full.length > NAME_MAX) out.push(`text: ${quote(el.text)}`);
    if (hasPlaceholderText(el)) out.push('copy: placeholder, write real copy that fits this screen');
  }
  if (FONT_SIZE_TYPES.has(el.type) && el.fontSize) out.push(`font size: ${el.fontSize}px`);
  if (el.type === 'image') {
    const asset = assets.find((x) => x.id === el.assetId);
    const path = el.assetId ? assetPaths.get(el.assetId) : undefined;
    if (asset && path) {
      out.push(
        asset.role === 'use-as-is'
          ? `asset: ${path} (use-as-is, original ${asset.width}×${asset.height})`
          : `asset: ${path} (reference-only: inspiration for what to build here, do not embed)`,
      );
    } else out.push('asset: missing (use a placeholder)');
  }
  if (el.type === 'toggle') out.push(`state: ${el.checked ? 'on' : 'off'}`);
  if (el.type === 'checkbox') out.push(`checked: ${el.checked ? 'yes' : 'no'}`);
  if (el.type === 'carousel') out.push(`slides: ${el.slideCount ?? 3}`);
  if (el.type === 'tabbar') out.push(`tabs: ${el.tabCount ?? 4}`);
  if (el.type === 'icon' && el.iconHint?.trim()) out.push(`icon: ${oneLine(el.iconHint)}`);
  if ((el.type === 'line' || el.type === 'arrow') && el.points) {
    const [x1, y1, x2, y2] = el.points;
    const r = Math.round;
    out.push(
      `${el.type === 'arrow' ? 'points' : 'runs'} from (${r(el.x + x1 * el.w)},${r(el.y + y1 * el.h)}) to (${r(el.x + x2 * el.w)},${r(el.y + y2 * el.h)})`,
    );
  }
  if (el.rotation) out.push(`rotation: ${Math.round(el.rotation)}°`);
  return out;
}

/** Build spec.md from a project. Pure: no DOM, no blobs. */
export function buildSpec(project: Project): SpecResult {
  const a = analyze(project);
  const refs = new Map(a.ordered.map((n) => [n.el.id, n.ref]));
  const usedAssetIds = new Set(
    a.ordered.filter((n) => n.el.type === 'image' && n.el.assetId).map((n) => n.el.assetId!),
  );
  const assetPaths = exportAssetPaths(project.assets, usedAssetIds);
  const resolve = (id: string) => {
    const n = a.byId.get(id);
    return n ? `${quote(elementName(n.el) || TYPE_NAMES[n.el.type])} (#${n.ref})` : undefined;
  };
  const stickiesByTarget = new Map<string, string[]>();
  for (const s of a.stickies) {
    if (!s.target) continue;
    const list = stickiesByTarget.get(s.target.el.id) ?? [];
    list.push(s.el.text ?? '');
    stickiesByTarget.set(s.target.el.id, list);
  }

  const L: string[] = [];
  L.push(`# UI wireframe spec: ${project.name || 'Untitled'}`, '');
  L.push(SPEC_INTRO, '');
  L.push('`wireframe-annotated.png` is the same image with red `#n` tags that match the element numbers below.', '');

  L.push('## How to read this spec', '');
  L.push(`- Coordinates are pixels in the ${project.frame.width}×${project.frame.height} frame, origin top-left, written \`W×H @ x,y\`. Match these proportions and positions; make the build responsive where natural.`);
  L.push("- Nesting means visual containment: a child sits inside its parent's box. Build it as a child of that container.");
  L.push('- Siblings are listed in reading order (top to bottom, then left to right). `row:` lists items that sit side by side.');
  L.push('- The quoted name is the element label (or its visible text when it has no label). `text:` gives the exact visible copy when it differs.');
  L.push('- `behavior:` lines are interactions and animations to implement. Durations and delays are suggestions; keep them.');
  L.push('');

  L.push(...themeSection(project), '');
  L.push('## Frame', '', frameLine(project), '');

  // ---- element tree ----
  L.push('## Element tree', '');
  if (!a.roots.length) L.push('(empty)');
  const writeNode = (n: TreeNode, depth: number) => {
    const pad = '  '.repeat(depth);
    const sub = pad + '  ';
    L.push(`${pad}- ${refTitle(n)} (${describePosition(n.box, project.frame)}, ${fmtBox(n.box)})`);
    if (n.rowStart) L.push(`${sub}row: ${n.rowStart.map((x) => `#${x.ref}`).join(' → ')} (side by side, left to right)`);
    for (const line of propLines(n.el, a, project.assets, assetPaths)) L.push(`${sub}${line}`);
    if (n.el.note.trim()) L.push(`${sub}note: ${quote(n.el.note)}`);
    for (const b of n.el.behaviors) L.push(`${sub}behavior: ${serializeBehavior(b, resolve)}`);
    for (const s of stickiesByTarget.get(n.el.id) ?? []) L.push(`${sub}sticky note: ${quote(s)}`);
    for (const c of n.children) writeNode(c, depth + 1);
  };
  for (const r of a.roots) writeNode(r, 0);
  L.push('');

  // ---- behaviors summary ----
  L.push('## Behaviors summary', '');
  const bLines: string[] = [];
  for (const n of a.ordered) for (const b of n.el.behaviors) bLines.push(`- ${refTitle(n)}: ${serializeBehavior(b, resolve)}`);
  L.push(...(bLines.length ? bLines : ['(none)']), '');

  // ---- sticky notes ----
  L.push('## Sticky notes', '');
  if (!a.stickies.length) L.push('(none)');
  for (const s of a.stickies) {
    const where = s.target ? `attached to ${refTitle(s.target)}` : 'general note, applies to the whole screen';
    L.push(`- ${quote(s.el.text ?? '')}: ${where}`);
  }
  L.push('');

  // ---- freehand ----
  L.push('## Freehand', '');
  if (!a.freehand.length) L.push('(none)');
  else {
    L.push(
      `- ${a.freehand.length} freehand stroke${a.freehand.length === 1 ? '' : 's'}. These are hand-drawn sketches or annotations; look at wireframe.png to interpret them.`,
    );
    a.freehand.forEach((f, i) => {
      const over = f.target ? `, over ${refTitle(f.target)}` : '';
      L.push(`  - stroke ${i + 1}: ${describePosition(f.box, project.frame)}, ${fmtBox(f.box)}${over}`);
    });
  }
  L.push('');

  // ---- assets ----
  L.push('## Assets', '');
  if (!assetPaths.size) L.push('(none)');
  else {
    L.push('| path | role | original size | used by |', '|---|---|---|---|');
    for (const asset of project.assets) {
      const path = assetPaths.get(asset.id);
      if (!path) continue;
      const users = a.ordered.filter((n) => n.el.assetId === asset.id).map((n) => `#${n.ref}`);
      L.push(`| ${path} | ${asset.role} | ${asset.width}×${asset.height} | ${users.join(', ')} |`);
    }
  }
  L.push('');

  const warnings: string[] = [];
  if (a.offFrame.length)
    warnings.push(`${a.offFrame.length} element${a.offFrame.length === 1 ? ' is' : 's are'} outside the frame and left out of the spec.`);
  const missing = a.ordered.filter((n) => n.el.type === 'image' && (!n.el.assetId || !assetPaths.has(n.el.assetId)));
  if (missing.length) warnings.push(`${missing.length} image element(s) have no image file.`);

  return { markdown: L.join('\n'), analysis: a, refs, assetPaths, warnings };
}

/** design.json: raw project data with assets referenced by filename / path. */
export function buildDesignJson(project: Project, spec: SpecResult) {
  return {
    format: 'wireframer/design',
    version: 1,
    project: {
      ...project,
      assets: project.assets.map((a) => ({ ...a, path: spec.assetPaths.get(a.id) ?? null })),
    },
    refs: Object.fromEntries(spec.refs),
  };
}
