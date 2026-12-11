# Wireframer — Implementation Plan

A client-only wireframing tool whose main output is an **AI build bundle**: `wireframe.png` + `spec.md` + `design.json` + `assets/`.

---

## 1. Architecture

**Stack:** Vite + React 18 + TypeScript. Runtime deps: `react`, `react-dom`, `jszip`. Dev deps: `vitest`, `@vitejs/plugin-react`, `typescript`. No state library, no IndexedDB wrapper; both are small enough to write by hand.

```
src/
  model/        types.ts · defaults.ts (frame presets, component catalog + default sizes) · ids.ts
  store/        store.ts (state + actions, useSyncExternalStore) · history.ts (undo/redo)
  storage/      db.ts (IndexedDB) · projectFile.ts (.zip save/open)
  canvas/       Canvas.tsx (SVG root, pan/zoom) · ElementView.tsx (dispatch by type)
                renderers/ (shapes, components, image, sticky, freehand)
                SelectionOverlay.tsx (handles, marquee) · tools.ts (pointer state machine) · snap.ts
  panels/       Toolbar · Palette · Inspector (label/note/props) · BehaviorsPanel · ThemePanel
                FramePicker · ExportDialog
  export/       geometry.ts · tree.ts (containment) · order.ts (reading order) · position.ts (words)
                assets.ts (filename sanitize/dedupe) · behaviors.ts (serialize) · spec.ts (markdown)
                rasterize.ts (SVG → PNG) · bundle.ts (zip)
  export/__tests__/  fixtures/*.ts + tests (Vitest)
```

**Rendering:** a single `<svg>`. The frame is a white rect at the origin, and elements sit in frame coordinates (1 unit = 1 px of the target screen). The view is panned and zoomed with a `viewBox`. Each element is a `<g transform="translate rotate">` holding a type-specific renderer. All components are drawn as grayscale wireframe vectors, and images use `<image href=objectURL>`. The same renderer produces the export PNG, so the PNG always matches the canvas.

**Selection and transform:** a tool state machine (`idle → drawing | moving | resizing | marquee | panning`) handles pointer input. Resize uses 8 handles; images lock their aspect ratio by default (Shift toggles it). Grid snapping rounds to 8 px and is toggled with `G`. Rotation is stored and rendered, and it is edited as a number in the Inspector. There is no rotate handle, to keep the tool minimal.

---

## 2. Data model

```ts
type FramePreset = 'phone' | 'tablet' | 'desktop' | 'custom';
interface Frame { preset: FramePreset; width: number; height: number } // 390x844 / 820x1180 / 1440x900

type ShapeType = 'rect'|'ellipse'|'line'|'arrow'|'text'|'freehand'|'sticky-note'|'image';
type ComponentType = 'button'|'input'|'icon'|'navbar'|'tabbar'|'card'|'list-item'|'toggle'
  |'checkbox'|'dropdown'|'heading'|'paragraph'|'carousel'|'modal';
type ElementType = ShapeType | ComponentType;

interface BaseElement {
  id: string; type: ElementType;
  x: number; y: number; w: number; h: number; rotation: number; // degrees
  zIndex: number; label: string; note: string;
  behaviors: Behavior[];
}
// type-specific props (discriminated union on `type`):
//   line/arrow: points: [x1,y1,x2,y2] (local)  · freehand: points: number[] (local), strokeWidth
//   text/heading/paragraph/sticky-note/button: text
//   image: assetId, lockAspect: boolean
//   toggle/checkbox: checked · carousel: slideCount · list-item: hasIcon/hasChevron
//   icon: iconHint (free text, e.g. "search")

interface Asset {
  id: string; filename: string;           // sanitized, unique within project
  mimeType: string; width: number; height: number;
  role: 'use-as-is' | 'reference-only';
  // blob lives in IndexedDB `blobs` store keyed by id (not in the JSON)
}

type Trigger = 'load'|'hover'|'click'|'scroll-into-view'|'while-scrolling'|'custom';
type Effect = 'fade-in'|'slide-in'|'scale-pop'|'hover-lift'|'press-shrink'|'parallax'
  |'autoplay-carousel'|'open-modal'|'navigate'|'expand-collapse'|'loading-skeleton'|'custom';
interface Behavior {
  id: string; trigger: Trigger; effect: Effect;
  params: { durationMs?: number; delayMs?: number;
            direction?: 'up'|'down'|'left'|'right';
            speed?: 'slow'|'medium'|'fast';        // parallax
            intervalMs?: number;                   // autoplay
            targetId?: string; targetLabel?: string; // open-modal / navigate
  };
  description: string; // free text; alone (custom) or alongside a preset
}

interface Theme {
  styles: StylePreset[];                 // max 2 of tech|modern|minimalist|playful|corporate|editorial|luxury|retro
  primaryColor?: string; accentColor?: string;
  mode?: 'light'|'dark'|'either';
  fontVibe?: 'sans'|'serif'|'mono'|'rounded';
  vibe: string;
}

interface Project { id: string; name: string; theme: Theme; frame: Frame;
  elements: Element[]; assets: Asset[]; createdAt: number; updatedAt: number; version: 1 }
```

The element tree is derived only at export time. Each effect has a small schema of the params it uses, and the Behaviors panel uses it to show only the fields that apply. Both the role toggle on images (`use-as-is` / `reference-only`) and the badge on elements with behaviors come from this model.

---

## 3. Storage

- **IndexedDB** `wireframer` v1 has two object stores:
  - `projects` (key `id`): the Project JSON, without blobs.
  - `blobs` (key `assetId`): the original image `Blob`, never re-encoded.
- **Autosave** runs on a 500 ms debounce after any change. The last-opened project id is kept in `localStorage`, which holds only that small id.
- **Projects menu:** New, Open recent (a list from IndexedDB), Rename, Delete.
- **Save as .zip** writes `design.json` and `assets/<filename>`, the same layout as the AI bundle. **Open .zip** accepts either a saved project or an exported AI bundle, so an export can always be reopened and edited.
- Object URLs for canvas images are created once per asset and released on unload.

---

## 4. Undo/redo

The history is a snapshot stack of `{frame, elements, theme, assets(meta)}`, capped at 100 entries. Snapshots stay cheap because blobs are immutable and referenced by id; deleting an image element keeps its blob until the asset is unreferenced at save time. Continuous gestures (drag, resize, freehand, typing in a field) **commit once on gesture end** or on field blur, so one undo reverts one user action.

---

## 5. Export algorithm

**Inputs:** the project plus the blobs. **Outputs:** the four bundle parts. Everything except rasterization is a pure function, so it can be unit-tested.

### 5.1 Geometry and filtering
- Each element's axis-aligned bounding box (AABB) is computed after rotation.
- Elements that lie entirely outside the frame are dropped and listed in a warning in the Export dialog.
- Sticky notes and freehand strokes are taken out of the tree and handled separately (see 5.6 and 5.7).

### 5.2 Containment tree
- Only **container-capable** types can be parents: `rect, ellipse, card, modal, navbar, tabbar, list-item, carousel, image, input`, plus `button` (to hold an icon).
- B's parent is the **smallest-area** container whose AABB contains B's AABB within a **4 px tolerance**.
- Ties (equal boxes) go to the element with the lower `zIndex`, because the element behind is the container.
- An element can never contain itself, and no cycles are possible because area strictly decreases (equal-area ties are broken by z).
- Anything with no container becomes a root under the frame.

### 5.3 Reading order (siblings only)
1. Sort the siblings by top `y`.
2. **Row grouping:** go through them in order. An element joins the current row if its vertical span overlaps the row's band by at least **50% of the smaller height**; otherwise it starts a new row. The band grows as items join.
3. Rows keep their top-to-bottom order, and elements within a row are sorted by `x`.
4. The `rowId` is exposed so that the spec can say "row: Logo · Nav links · Menu icon" when a row has two or more items.

### 5.4 Spec references and positions
- Every element gets a stable reference number `#n` in depth-first reading order. The same numbers are drawn on `wireframe-annotated.png`.
- **Coarse position in words** is relative to the frame:
  - Vertical: top / middle / bottom, by the element's center in the frame thirds.
  - Horizontal: left / center / right.
  - "full width" if `w ≥ 90%` of the frame width, and "full height" likewise.
  - Examples: `top, full width` or `bottom-center`.
- Exact `WxH @ x,y` is given in frame pixels. For children, the offset relative to the parent is added as well.

### 5.5 Asset naming
- **On upload:** `sanitize(originalName)` lowercases, transliterates to ASCII, turns spaces and `_` into `-`, strips anything outside `[a-z0-9-.]`, collapses repeated `-`, and trims to 60 characters.
- The extension is taken from the MIME type (`png|jpg|webp|svg`).
- Empty names fall back to `image`. Duplicates in the project get `-2`, `-3`, and so on, before the extension.
- **On export:** only referenced assets are written. Uniqueness is checked again (case-insensitive), and every element's spec line uses exactly `assets/<filename>`.

### 5.6 Sticky notes
- A sticky note attaches to the smallest non-sticky element that contains its center.
- If none contains it, it attaches to the element with the **nearest edge**, provided that is within 64 px.
- Otherwise it is listed as a general note. Sticky notes appear both inline under their element and in their own section.

### 5.7 Freehand
- The spec gives the stroke count and each stroke's bounding box in words (for example, "3 strokes near top-right").
- It adds a pointer: "see wireframe.png; these are sketches/annotations, interpret visually."

### 5.8 Behavior serialization (one function, used both inline and in the summary)
- Format: `on <trigger> → <effect phrase> (<params>)`. For example:
  - `on hover → hover lift (200ms)`
  - `on scroll into view → slide in from left (400ms, delay 100ms)`
  - `on click/tap → open modal "Sign up" (#7)`
- A preset that also has a description adds ` — "<description>"`.
- A custom behavior reads `custom → "<description>"`.
- A custom trigger with a preset effect reads `<description> → <effect>`.

### 5.9 spec.md sections
1. The intro header text, verbatim from the brief.
2. **Theme:** style presets, colors as hex, light/dark mode, font vibe, and the vibe text.
3. **Frame:** for example, `Phone, 390x844`.
4. **Element tree:** an indented list. Each item gives `#n Type "Label" (position words, WxH @ x,y)`, then `asset:`, `note:`, `behavior:` and `sticky:` sub-lines, plus component props such as button text or a toggle's state.
5. **Behaviors summary:** one line per behavior, each starting `#n Type "Label": …`.
6. **Sticky notes.**
7. **Freehand.**
8. **Assets table:** path, role, and pixel size.

### 5.10 PNG rendering
1. Clone the frame's SVG subtree, without the selection UI or badges.
2. Inline the images as data URLs.
3. Draw it to a `<canvas>` at **1x**, so pixel coordinates match the spec, then export it with `toBlob`.
4. Render `wireframe-annotated.png` the same way, with small `#n` tags on every element.

### 5.11 Clipboard shortcut
"Copy spec" puts spec.md on the clipboard. When the spec is used without the zip, its header notes which asset paths are not included.

---

## 6. Behaviors panel UX
- The panel shows a list of behavior cards, each with a trigger dropdown, an effect dropdown, the param fields for that effect, and a description textarea.
- **"+ Add behavior"** creates a hover-lift preset by default. **"+ Custom"** creates one with trigger and effect set to custom, with only the textarea.
- For open-modal and navigate, the target can be picked from a list of labeled elements or typed in as a label.
- Elements with behaviors show a small ⚡ badge with a count. The badge appears on the canvas only.

## 7. Theme panel
- Style chips allow at most 2 selections; a third click replaces the oldest.
- Primary and accent color pickers each have a "none" option.
- The panel also has light / dark / either, the font vibe chips, and a vibe textarea.
- The theme never changes the canvas styling.

## 8. Keyboard shortcuts
| Key | Action |
|---|---|
| V | select |
| R | rect |
| O | ellipse |
| L | line |
| A | arrow |
| T | text |
| P | pen |
| N | sticky note |
| G | grid snap |
| Space-drag | pan |
| ⌘/Ctrl-wheel or pinch | zoom |
| Del / Backspace | delete |
| ⌘Z / ⇧⌘Z | undo / redo |
| ⌘D | duplicate |
| ⌘A | select all |
| Arrows / ⇧Arrows | nudge 1 / 8 px |
| ] / [ | bring forward / send backward |
| ⌘S | save .zip |
| ⌘E | export |
| Esc | deselect, back to select tool |
| Enter on a selected element | edit its label |

---

## 9. Build order (each step leaves a runnable app)
1. Scaffold, data model types, store, and the canvas with the frame, pan/zoom, and drawing rect / ellipse / line / arrow / text / freehand.
2. Selection, move, resize, multi-select, marquee, grid snapping, and the Inspector (label, note, props, rotation).
3. Component palette: drag-to-place for all 14 wireframe components, plus sticky notes.
4. Images: upload and drop, IndexedDB blobs, aspect lock, role toggle, filename sanitize and dedupe.
5. Behaviors panel and badges.
6. Theme panel.
7. Persistence (autosave, project list, .zip save/open), undo/redo, duplicate, full shortcuts.
8. Export: the pure spec pipeline with **Vitest tests on fixtures**, then PNG rendering, the zip, and copy-to-clipboard.

### Tests (Vitest, `src/export/__tests__`)
Each fixture project is built in code:
- **landing:** navbar, hero image, heading, paragraph, button, tabbar.
- **nested-cards:** a card containing an image and text, inside a list, with equal-box ties.
- **row-tolerance:** items in a row whose `y` is offset by a few pixels or whose heights differ; two rows close together.
- **assets-dedupe:** `Hero Photo.JPG`, `hero-photo.jpg`, `héro photo!!.png`, and an empty name.
- **behaviors:** every trigger × a sample of effects, custom-only, preset+description, and a modal target.
- **stickies:** a sticky inside a card, one near a button, and one far from everything.

The tests check the tree shape, the order, the filenames, the exact serialized behavior lines, and a snapshot of the whole spec.md for the landing fixture.

## 10. Acceptance check
1. Build the "Done when" landing screen in the browser pane: hero image, a button with a hover-lift behavior, and the modern + minimalist theme.
2. Export it, then inspect the zip contents and spec.md.
3. Build a page from the bundle in a scratch folder to confirm that it uses the asset files, matches the layout, applies the behaviors and follows the theme.

---

## 11. Pages (added after v1)
- `Project.pages: Page[]` (`{ id, name, elements }`) replaces `Project.elements`. All pages share the frame, theme and assets, and the first page is the start page. `version` is now 2.
- **Migration** (`src/model/migrate.ts`): a v1 project's `elements` becomes a single page named "Home". It runs whenever a project loads, whether from IndexedDB, a saved .zip or an exported bundle.
- **Editor:** `EditorState.pageId` is the page being edited. Element actions act on that page. Each undo snapshot records the page it was taken on, so undo and redo jump back to it.
- **Navigate behavior:** gains `params.targetPageId`; free text in `targetLabel` is still available for destinations outside the project. When a page is deleted, links to it turn into its name as free text.
- **Export:** a single page keeps exactly the v1 output. With several pages:
  - images go in `wireframes/NN-<slug>.png` and `wireframes/NN-<slug>-annotated.png`
  - the spec adds a Pages map, including any pages no other page links to
  - each page gets its own Element tree, Behaviors, Sticky notes and Freehand subsections
  - `design.json` lists each page's image paths and `#n` refs
