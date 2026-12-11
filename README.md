# Wireframer

A minimal, client-only wireframing tool for websites and apps, documents, and presentations. Its output is built for an LLM to implement:
an **AI bundle** with a rendered image, a structured spec, the raw design data, and your real image files.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # export logic unit tests (Vitest)
npm run build    # typecheck + production build
```

## Using it

1. **What you're designing:** choose **Website / app**, **Document** or **Presentation** in the top bar, or when you create a project (File → Projects…). Then pick the frame size next to it:
   - Website / app: Phone, Tablet or Desktop
   - Document: US Letter or A4
   - Presentation: Slide 16:9 or 4:3
   - Any kind can use Custom. All pages share the frame.
   - **Pages / slides:** use the bar above the canvas. **+ Page** (or **+ Slide**) adds one; double-click a tab to rename it; the ▾ menu duplicates, reorders or deletes. In a website, the first page (⌂) is the start page.
2. **Components:** the palette is grouped by category and shows the components that suit what you're designing. Type in **Filter components…** to search all of them; the rest sit under the collapsed group at the bottom. Click a palette item to stack it below the last element, or drag it to a spot.
   - A navbar docks to the top. A tab bar, footer or bottom sheet docks to the bottom. A sidebar docks to the left. A FAB goes bottom-right.
   - In documents and slides, body content fills the space between the margins. Page header, footer and page number dock into the margins.
   - List-style components (tabs, menus, tables, lists, accordions and so on) take one item per line. Edit them in the Element tab or by double-clicking.
3. **Images:** drop PNG, JPG, SVG or WebP files onto the canvas, paste them, or use the image tool.
   - Images keep their aspect ratio. Hold Shift while resizing to free it.
   - Mark each image **Use as-is** (the exact file is used) or **Reference only** (inspiration).
4. **Labels and notes:** set them in the Element tab. Double-click an element (or press Enter) to edit its text in place.
   - **AI request:** an instruction to the AI about an element, separate from its visible text. For example, "make this red". Elements with a request show an orange **AI** badge.
   - Click empty canvas to see the page or slide panel. There you can set an AI request for the whole page and its notes. In a presentation these are the speaker notes.
5. **Behaviors:** in the Behaviors tab, combine a preset trigger and effect, write a free-text description, or both. Elements that have behaviors show a ⚡ badge.
   - To link a button to another page, pick **On click/tap → Navigate to**, then choose a page, or pick **+ New page** to create the destination. **Open →** jumps to it.
6. **Theme:** pick up to two styles, optional colors, light/dark, a font vibe, and a free-text vibe. The theme is metadata for the AI only; the canvas stays grayscale.
7. **Exact / Liberty:** use the toggle in the top bar to say how literally the AI should follow the wireframe.
   - **Exact:** keep every element, position, size and piece of copy, with minimal changes.
   - **Liberty:** the wireframe is the idea; the AI fleshes it out and improves the layout and copy.
   - AI requests apply in both modes.
8. **Export for AI** (⌘E) downloads the zip. **Copy spec** puts `spec.md` on the clipboard.

Projects autosave to IndexedDB. **File → Save as .zip** writes a portable project. **File → Open .zip** accepts either a saved project or an exported AI bundle.

### Shortcuts

| Key | Action |
|---|---|
| V | select |
| R | rectangle |
| O | ellipse |
| L | line |
| A | arrow |
| T | text |
| P | pen |
| N | sticky note |
| G | toggle grid snap |
| Space + drag | pan |
| ⌘ + scroll, or pinch | zoom |
| ⇧1 | fit frame |
| Delete | delete |
| ⌘Z / ⇧⌘Z | undo / redo |
| ⌘D | duplicate |
| ⌘C / ⌘V | copy / paste |
| ⌘A | select all |
| Arrows | nudge 1px (Shift: 8px) |
| ] / [ | bring forward / send backward |
| Enter | edit text |
| ⌘S | save .zip |
| ⌘E | export |
| Esc | deselect |

## The AI bundle

```
wireframe.png            frame rendered at 1x, so pixels match the spec coordinates
wireframe-annotated.png  the same image with #n tags that match the spec
spec.md                  the LLM-readable spec
design.json              raw project data; assets are referenced by path
assets/                  the original image files, with sanitized unique names
```

With more than one page, the images go in `wireframes/` as `01-home.png`, `01-home-annotated.png`, `02-trail-list.png`, and so on. The spec then adds a **Pages** map that shows which elements navigate where. Each page gets its own section, and element numbers restart on every page.

`spec.md` has these sections:
1. Intro: the kind (UI, document or presentation), the mode (Exact or Liberty), and how to read the spec
2. Theme
3. Frame
4. Pages map (multi-page projects only)
5. For each page or slide:
   - Notes or speaker notes, if any
   - AI requests, if any: the whole page first, then each element
   - Element tree, built from containment and listed in reading order
   - Behaviors summary
   - Sticky notes, each attached to its nearest or containing element
   - Freehand strokes
6. Asset table

The export algorithm is described in [PLAN.md](PLAN.md#5-export-algorithm), and its code lives in `src/export/`.
