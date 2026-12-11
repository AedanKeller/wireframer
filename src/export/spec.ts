import { FRAME_PRESETS, FONT_SIZE_TYPES, hasPlaceholderText, ITEM_TYPES, SELECTABLE_TYPES, STYLE_LABELS, TEXT_TYPES, TYPE_NAMES, unitName } from '../model/defaults';
import type { Asset, Fidelity, Page, Project, ProjectKind, WElement } from '../model/types';
import { serializeBehavior, type Resolvers } from './behaviors';
import { describePosition, fmtBox } from './position';
import { analyze, type Analysis, type TreeNode } from './tree';
import { exportAssetPaths } from './assets';
import { slugify } from './slug';

export const SPEC_INTRO =
  "This is a UI wireframe. Use wireframe.png for visual layout, this spec for structure, labels, behaviors, and style. Image files are in assets/. Use 'use-as-is' images directly at the given paths; treat 'reference-only' images as inspiration.";

export interface PageSpec {
  page: Page;
  /** 1-based position; page 1 is the start page. */
  index: number;
  analysis: Analysis;
  /** element id → #n (numbers restart on each page) */
  refs: Map<string, number>;
  /** Bundle paths of this page's rendered images. */
  image: string;
  annotatedImage: string;
}

export interface SpecResult {
  markdown: string;
  pages: PageSpec[];
  /** asset id → "assets/<file>" (only assets used inside the frame on some page) */
  assetPaths: Map<string, string>;
  warnings: string[];
}

/**
 * Image paths for each page. A single page keeps the classic names
 * (wireframe.png); several pages go in wireframes/NN-<page-slug>.png.
 */
export function pageImagePaths(pages: Page[]): { image: string; annotatedImage: string }[] {
  if (pages.length === 1) return [{ image: 'wireframe.png', annotatedImage: 'wireframe-annotated.png' }];
  return pages.map((pg, i) => {
    const base = `wireframes/${String(i + 1).padStart(2, '0')}-${slugify(pg.name, 'page')}`;
    return { image: `${base}.png`, annotatedImage: `${base}-annotated.png` };
  });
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

function themeSection(p: Project, imageRef: string): string[] {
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
  out.push(`The wireframe is intentionally grayscale. Take colors, typography and mood from this section, not from ${imageRef}.`);
  return out;
}

const PRESET_DETAIL: Record<string, string> = {
  phone: ' (mobile)',
  tablet: ' (tablet)',
  desktop: ' (desktop web)',
  letter: ' page, portrait (8.5×11 in at 96 dpi)',
  a4: ' page, portrait (210×297 mm at 96 dpi)',
};

function frameLine(p: Project): string {
  const f = p.frame;
  const kind = f.preset === 'custom' ? (p.kind === 'ui' ? 'Custom' : `Custom ${unitName(p.kind)}`) : FRAME_PRESETS[f.preset].label;
  return `- ${kind}${PRESET_DETAIL[f.preset] ?? ''}, ${f.width}×${f.height} px`;
}

const KIND_NOUN: Record<ProjectKind, string> = { ui: 'UI', document: 'Document', presentation: 'Presentation' };

/** Opening paragraph. The single-page UI wording is fixed (SPEC_INTRO). */
function introText(kind: ProjectKind, count: number): string {
  const tail =
    "Image files are in assets/. Use 'use-as-is' images directly at the given paths; treat 'reference-only' images as inspiration.";
  if (kind === 'ui')
    return count === 1
      ? SPEC_INTRO
      : `This is a multi-page UI wireframe with ${count} pages. Use the images in wireframes/ for visual layout (one per page), this spec for structure, labels, behaviors, navigation, and style. ${tail}`;
  const what = kind === 'document' ? 'document' : 'presentation (slide deck)';
  const unit = unitName(kind);
  const imgs = count === 1 ? 'wireframe.png' : `the images in wireframes/ (one per ${unit})`;
  const n = count === 1 ? `one ${unit}` : `${count} ${unit}s`;
  return `This is a ${what} wireframe with ${n}. Use ${imgs} for visual layout, this spec for structure, content, and style. ${tail}`;
}

export const FIDELITY_TEXT: Record<Fidelity, string[]> = {
  exact: [
    '## Mode: Exact',
    '',
    'Follow this wireframe as closely as the medium allows.',
    '- Keep every element with its position, size, order, nesting and copy as given. Coordinates are targets, not suggestions.',
    '- Do not add, remove, merge, restyle or reorder elements or sections beyond what is needed to make it work (responsiveness, accessibility, real copy in place of placeholders).',
    '- Fill only what the wireframe leaves open (colors, fonts, placeholder imagery) from the Theme section, and keep it minimal.',
    '- `AI request:` lines always apply.',
  ],
  liberty: [
    '## Mode: Liberty',
    '',
    'This wireframe is the idea, not the blueprint. Treat it as a starting point and flesh it out.',
    "- Keep the intent: the content and its hierarchy, the main sections, key actions, behaviors, 'use-as-is' assets and the theme.",
    '- Everything else is yours to improve: refine layout, spacing and proportions, write strong real copy, and add the supporting elements and sections a finished, polished version would have.',
    '- Coordinates and sizes are rough guides to placement and emphasis, not exact targets.',
    '- `AI request:` lines always apply.',
  ],
};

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
  if ((el.type === 'icon' || el.type === 'fab') && el.iconHint?.trim()) out.push(`icon: ${oneLine(el.iconHint)}`);
  if (el.type === 'radio') out.push(`selected: ${el.checked ? 'yes' : 'no'}`);
  if (el.variant) {
    const key = el.type === 'chart' ? 'chart type' : el.type === 'alert' ? 'alert type' : 'style';
    out.push(`${key}: ${el.variant}`);
  }
  if (ITEM_TYPES.has(el.type)) {
    const items = el.items ?? [];
    if (el.type === 'table') {
      out.push(`table: ${el.rows ?? 4} rows × ${items.length || el.cols || 3} columns`);
      if (items.length) out.push(`columns: ${items.map(quote).join(', ')}`);
    } else if (items.length) {
      let line = `${el.type === 'accordion' ? 'sections' : el.type === 'toc' ? 'entries' : 'items'}: ${items.map(quote).join(', ')}`;
      if (SELECTABLE_TYPES.has(el.type)) {
        const sel = el.selectedIndex ?? (el.type === 'accordion' ? -1 : 0);
        const picked = items[sel];
        line += el.type === 'accordion' ? ` (expanded: ${picked ? quote(picked) : 'none'})` : picked ? ` (selected: ${quote(picked)})` : '';
      }
      out.push(line);
    }
    if (!TEXT_TYPES.has(el.type) && hasPlaceholderText(el)) out.push('copy: placeholder, write real items that fit this screen');
  }
  if (el.type === 'slider') out.push(`value: ${el.value ?? 0}%`);
  if (el.type === 'progress') out.push(`progress: ${el.value ?? 0}%`);
  if (el.type === 'stepper') out.push(`value: ${el.value ?? 0}`);
  if (el.type === 'rating') out.push(`rating: ${el.value ?? 0} of ${el.count ?? 5} stars`);
  if (el.type === 'pagination') out.push(`page ${el.value ?? 1} of ${el.count ?? 5}`);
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
  const multi = project.pages.length > 1;
  const paths = pageImagePaths(project.pages);
  const pages: PageSpec[] = project.pages.map((page, i) => {
    const analysis = analyze({ frame: project.frame, elements: page.elements });
    return {
      page,
      index: i + 1,
      analysis,
      refs: new Map(analysis.ordered.map((n) => [n.el.id, n.ref])),
      ...paths[i],
    };
  });

  const usedAssetIds = new Set<string>();
  for (const ps of pages)
    for (const n of ps.analysis.ordered) if (n.el.type === 'image' && n.el.assetId) usedAssetIds.add(n.el.assetId);
  const assetPaths = exportAssetPaths(project.assets, usedAssetIds);

  const pageById = new Map(pages.map((ps) => [ps.page.id, ps]));
  const kind = project.kind;
  const Unit = unitName(kind, true);
  const unit = unitName(kind);
  const isUi = kind === 'ui';
  const pageTitle = (ps: PageSpec) => quote(ps.page.name || `${Unit} ${ps.index}`);
  const startTag = (ps: PageSpec) => (isUi && ps.index === 1 ? ' (start page)' : '');
  const resolversFor = (ps: PageSpec): Resolvers => ({
    element: (id) => {
      const n = ps.analysis.byId.get(id);
      return n ? `${quote(elementName(n.el) || TYPE_NAMES[n.el.type])} (#${n.ref})` : undefined;
    },
    page: (id) => {
      const target = pageById.get(id);
      return target ? pageTitle(target) : undefined;
    },
  });

  const L: string[] = [];
  L.push(`# ${KIND_NOUN[kind]} wireframe spec: ${project.name || 'Untitled'}`, '');
  L.push(introText(kind, pages.length), '');
  if (!multi) L.push('`wireframe-annotated.png` is the same image with red `#n` tags that match the element numbers below.', '');
  else L.push(`Each ${unit} also has an \`-annotated.png\` image with red \`#n\` tags that match that ${unit}'s element numbers.`, '');

  L.push(...FIDELITY_TEXT[project.fidelity], '');

  L.push('## How to read this spec', '');
  const coordAdvice =
    project.fidelity === 'liberty'
      ? 'Use them as a rough guide to placement and emphasis.'
      : isUi
        ? 'Match these proportions and positions; make the build responsive where natural.'
        : 'Match these proportions and positions.';
  L.push(`- Coordinates are pixels in the ${project.frame.width}×${project.frame.height} frame, origin top-left, written \`W×H @ x,y\`. ${coordAdvice}`);
  if (kind === 'document')
    L.push(
      `- Produce a document in the format the user asks for (Word, Google Docs, PDF, or an HTML/CSS print layout if unspecified). Each wireframe page is one page of the document${multi ? '; keep the page breaks' : ''}.`,
    );
  if (kind === 'presentation')
    L.push(
      '- Produce a slide deck in the format the user asks for (PowerPoint, Google Slides, Keynote, or HTML slides if unspecified). Each wireframe slide is one slide, in order. Put speaker notes in the slide notes.',
    );
  L.push("- Nesting means visual containment: a child sits inside its parent's box. Build it as a child of that container.");
  L.push('- Siblings are listed in reading order (top to bottom, then left to right). `row:` lists items that sit side by side.');
  L.push('- The quoted name is the element label (or its visible text when it has no label). `text:` gives the exact visible copy when it differs.');
  L.push('- `behavior:` lines are interactions and animations to implement. Durations and delays are suggestions; keep them.');
  L.push(
    '- `AI request:` lines are direct instructions from the designer about that element (for example "make this red"). They are not visible copy. Always apply them; where one conflicts with the wireframe or theme, the request wins.',
  );
  if (multi) {
    if (isUi) L.push('- Build each page as its own screen or route. Page 1 is the start page.');
    L.push(`- Element numbers (\`#n\`) restart on every ${unit}. \`navigate to page "X"\` means go to the ${unit} named X in this spec.`);
  }
  L.push('');

  L.push(...themeSection(project, multi ? 'the wireframe images' : 'wireframe.png'), '');
  L.push('## Frame', '', frameLine(project), '');

  // ---- page map ----
  if (multi) {
    L.push(`## ${Unit}s`, '');
    for (const ps of pages) {
      L.push(`- ${Unit} ${ps.index} ${pageTitle(ps)}${startTag(ps)}: ${ps.image}`);
      const res = resolversFor(ps);
      for (const n of ps.analysis.ordered)
        for (const b of n.el.behaviors)
          if (b.effect === 'navigate') L.push(`  - ${refTitle(n)}: ${serializeBehavior(b, res)}`);
    }
    const linked = new Set(pages.flatMap((ps) => ps.page.elements.flatMap((e) => e.behaviors.map((b) => b.params.targetPageId))));
    const orphans = pages.filter((ps) => ps.index > 1 && !linked.has(ps.page.id));
    if (orphans.length && isUi)
      L.push('', `Not linked from any page: ${orphans.map(pageTitle).join(', ')}. Make them reachable in a way that fits the design.`);
    L.push('');
  }

  // ---- per-page sections ----
  const h2 = multi ? '###' : '##';
  for (const ps of pages) {
    const a = ps.analysis;
    const res = resolversFor(ps);
    const img = multi ? ps.image : 'wireframe.png';
    if (multi) L.push(`## ${Unit} ${ps.index}: ${ps.page.name || 'Untitled'}${startTag(ps)}`, '', `Image: ${ps.image} (annotated: ${ps.annotatedImage})`, '');
    if (ps.page.notes?.trim()) L.push(`${kind === 'presentation' ? 'Speaker notes' : `${Unit} notes`}: ${quote(ps.page.notes)}`, '');

    const requests: string[] = [];
    if (ps.page.prompt?.trim()) requests.push(`- This whole ${unit}: ${quote(ps.page.prompt)}`);
    for (const n of a.ordered) if (n.el.prompt?.trim()) requests.push(`- ${refTitle(n)}: ${quote(n.el.prompt)}`);
    if (requests.length) L.push(`${h2} AI requests`, '', ...requests, '');

    const stickiesByTarget = new Map<string, string[]>();
    for (const s of a.stickies) {
      if (!s.target) continue;
      const list = stickiesByTarget.get(s.target.el.id) ?? [];
      list.push(s.el.text ?? '');
      stickiesByTarget.set(s.target.el.id, list);
    }

    L.push(`${h2} Element tree`, '');
    if (!a.roots.length) L.push('(empty)');
    const writeNode = (n: TreeNode, depth: number) => {
      const pad = '  '.repeat(depth);
      const sub = pad + '  ';
      L.push(`${pad}- ${refTitle(n)} (${describePosition(n.box, project.frame)}, ${fmtBox(n.box)})`);
      if (n.rowStart) L.push(`${sub}row: ${n.rowStart.map((x) => `#${x.ref}`).join(' → ')} (side by side, left to right)`);
      for (const line of propLines(n.el, a, project.assets, assetPaths)) L.push(`${sub}${line}`);
      if (n.el.note.trim()) L.push(`${sub}note: ${quote(n.el.note)}`);
      if (n.el.prompt?.trim()) L.push(`${sub}AI request: ${quote(n.el.prompt)}`);
      for (const b of n.el.behaviors) L.push(`${sub}behavior: ${serializeBehavior(b, res)}`);
      for (const s of stickiesByTarget.get(n.el.id) ?? []) L.push(`${sub}sticky note: ${quote(s)}`);
      for (const c of n.children) writeNode(c, depth + 1);
    };
    for (const r of a.roots) writeNode(r, 0);
    L.push('');

    L.push(`${h2} Behaviors summary`, '');
    const bLines: string[] = [];
    for (const n of a.ordered) for (const b of n.el.behaviors) bLines.push(`- ${refTitle(n)}: ${serializeBehavior(b, res)}`);
    L.push(...(bLines.length ? bLines : ['(none)']), '');

    L.push(`${h2} Sticky notes`, '');
    if (!a.stickies.length) L.push('(none)');
    for (const s of a.stickies) {
      const where = s.target ? `attached to ${refTitle(s.target)}` : `general note, applies to the whole ${multi || !isUi ? unit : 'screen'}`;
      L.push(`- ${quote(s.el.text ?? '')}: ${where}`);
    }
    L.push('');

    L.push(`${h2} Freehand`, '');
    if (!a.freehand.length) L.push('(none)');
    else {
      L.push(
        `- ${a.freehand.length} freehand stroke${a.freehand.length === 1 ? '' : 's'}. These are hand-drawn sketches or annotations; look at ${img} to interpret them.`,
      );
      a.freehand.forEach((f, i) => {
        const over = f.target ? `, over ${refTitle(f.target)}` : '';
        L.push(`  - stroke ${i + 1}: ${describePosition(f.box, project.frame)}, ${fmtBox(f.box)}${over}`);
      });
    }
    L.push('');
  }

  // ---- assets ----
  L.push('## Assets', '');
  if (!assetPaths.size) L.push('(none)');
  else {
    L.push('| path | role | original size | used by |', '|---|---|---|---|');
    for (const asset of project.assets) {
      const path = assetPaths.get(asset.id);
      if (!path) continue;
      const users = pages.flatMap((ps) =>
        ps.analysis.ordered.filter((n) => n.el.assetId === asset.id).map((n) => (multi ? `${ps.page.name} #${n.ref}` : `#${n.ref}`)),
      );
      L.push(`| ${path} | ${asset.role} | ${asset.width}×${asset.height} | ${users.join(', ')} |`);
    }
  }
  L.push('');

  const warnings: string[] = [];
  for (const ps of pages) {
    const where = multi ? ` on ${unit} "${ps.page.name}"` : '';
    const off = ps.analysis.offFrame.length;
    if (off) warnings.push(`${off} element${off === 1 ? ' is' : 's are'} outside the frame${where} and left out of the spec.`);
    const missing = ps.analysis.ordered.filter((n) => n.el.type === 'image' && (!n.el.assetId || !assetPaths.has(n.el.assetId)));
    if (missing.length) warnings.push(`${missing.length} image element(s)${where} have no image file.`);
  }

  return { markdown: L.join('\n'), pages, assetPaths, warnings };
}

/** design.json: raw project data with assets referenced by path, plus per-page refs and image paths. */
export function buildDesignJson(project: Project, spec: SpecResult) {
  return {
    format: 'wireframer/design',
    version: 2,
    project: {
      ...project,
      assets: project.assets.map((a) => ({ ...a, path: spec.assetPaths.get(a.id) ?? null })),
    },
    pages: spec.pages.map((ps) => ({
      id: ps.page.id,
      name: ps.page.name,
      image: ps.image,
      annotatedImage: ps.annotatedImage,
      refs: Object.fromEntries(ps.refs),
    })),
  };
}
