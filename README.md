# Wireframer

A minimal, client-only UI wireframing tool whose output is built for an LLM to implement:
an **AI bundle** with a rendered image, a structured spec, the raw design data, and your real image files.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # export logic unit tests (Vitest)
npm run build    # typecheck + production build
```

## Using it

1. **Frame:** pick Phone, Tablet, Desktop or Custom in the top bar. All pages share it.
   - **Pages:** use the bar above the canvas. **+ Page** adds one; double-click a tab to rename it; the ▾ menu duplicates, reorders or deletes. The first page (⌂) is the start page.
2. **Components:** click a palette item to stack it below the last element, or drag it to a spot. A navbar docks to the top and a tab bar to the bottom.
3. **Images:** drop PNG, JPG, SVG or WebP files onto the canvas, paste them, or use the image tool.
   - Images keep their aspect ratio. Hold Shift while resizing to free it.
   - Mark each image **Use as-is** (the exact file is used) or **Reference only** (inspiration).
4. **Labels and notes:** set them in the Element tab. Double-click an element (or press Enter) to edit its text in place.
5. **Behaviors:** in the Behaviors tab, combine a preset trigger and effect, write a free-text description, or both. Elements that have behaviors show a ⚡ badge.
   - To link a button to another page, pick **On click/tap → Navigate to**, then choose a page, or pick **+ New page** to create the destination. **Open →** jumps to it.
6. **Theme:** pick up to two styles, optional colors, light/dark, a font vibe, and a free-text vibe. The theme is metadata for the AI only; the canvas stays grayscale.
7. **Export for AI** (⌘E) downloads the zip. **Copy spec** puts `spec.md` on the clipboard.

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
1. Intro and how to read the spec
2. Theme
3. Frame
4. Pages map (multi-page projects only)
5. For each page:
   - Element tree, built from containment and listed in reading order
   - Behaviors summary
   - Sticky notes, each attached to its nearest or containing element
   - Freehand strokes
6. Asset table

The export algorithm is described in [PLAN.md](PLAN.md#5-export-algorithm), and its code lives in `src/export/`.
