import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ELEMENT_DEFAULTS, ITEM_TYPES, makeElement, TEXT_TYPES } from '../model/defaults';
import type { ElementType, WElement } from '../model/types';
import { aabb, intersects, unionBox, type Box } from '../export/geometry';
import { assetUrl } from '../storage/blobs';
import { editPage, mapElements, maxZ, pageElements, placeElement, updateElement } from '../store/actions';
import { beginGesture, currentPage, endGesture, getState, live, setState, useStore, type Tool } from '../store/store';
import { FrameContent } from './FrameContent';
import { importImageFile, isAcceptedImage } from './images';
import { FONT } from './renderers/ElementShape';

const GRID = 8;
const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
type Handle = (typeof HANDLES)[number];
const HANDLE_CURSOR: Record<Handle, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
};

interface View {
  x: number;
  y: number;
  zoom: number;
}
type Pt = { x: number; y: number };

type Drag =
  | { kind: 'pan'; startClient: Pt; startView: View }
  | { kind: 'move'; start: Pt; primary: string; origins: Map<string, Pt>; moved: boolean; clickedId: string; shift: boolean }
  | { kind: 'resize'; start: Pt; handle: Handle; orig: WElement }
  | { kind: 'draw'; id: string; start: Pt; type: Tool }
  | { kind: 'freehand'; id: string; pts: Pt[] }
  | { kind: 'marquee'; start: Pt; base: string[] };

export function snapV(v: number) {
  return getState().gridSnap ? Math.round(v / GRID) * GRID : Math.round(v);
}

function isTyping() {
  const a = document.activeElement as HTMLElement | null;
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
}

export function Canvas() {
  const project = useStore((s) => s.project);
  const page = useStore((s) => currentPage(s));
  const selection = useStore((s) => s.selection);
  const tool = useStore((s) => s.tool);
  const gridSnap = useStore((s) => s.gridSnap);
  const editingId = useStore((s) => s.editingId);
  const fitRequest = useStore((s) => s.fitRequest);

  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ x: -40, y: -40, zoom: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const drag = useRef<Drag | null>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const spaceRef = useRef(false);
  const [dropHover, setDropHover] = useState(false);
  const [, setTick] = useState(0);

  // ---- sizing / fit ----
  useLayoutEffect(() => {
    const el = wrapRef.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fit = useCallback(() => {
    const { frame } = getState().project;
    const el = wrapRef.current;
    if (!el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    const pad = Math.min(96, w / 4, h / 4);
    const zoom = Math.max(0.1, Math.min((w - pad) / frame.width, (h - pad) / frame.height, 1.5));
    setView({ zoom, x: frame.width / 2 - w / 2 / zoom, y: frame.height / 2 - h / 2 / zoom });
  }, []);

  const sized = size.w > 0;
  useEffect(() => {
    if (sized) fit();
  }, [fitRequest, sized, fit]);

  // Re-render when asset blobs finish loading (object URLs become available).
  useEffect(() => {
    const t = setTimeout(() => setTick((n) => n + 1), 50);
    return () => clearTimeout(t);
  }, [project.assets]);

  // ---- space-to-pan ----
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTyping()) {
        spaceRef.current = true;
        setSpaceDown(true);
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceRef.current = false;
        setSpaceDown(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // ---- wheel: pan, ctrl/cmd (and pinch) zoom ----
  useEffect(() => {
    const el = wrapRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = viewRef.current;
      if (e.ctrlKey || e.metaKey) {
        const rect = el.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const wx = v.x + mx / v.zoom;
        const wy = v.y + my / v.zoom;
        const zoom = Math.min(4, Math.max(0.1, v.zoom * Math.exp(-e.deltaY * 0.01)));
        setView({ zoom, x: wx - mx / zoom, y: wy - my / zoom });
      } else {
        setView({ ...v, x: v.x + e.deltaX / v.zoom, y: v.y + e.deltaY / v.zoom });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // expose zoom controls to the toolbar
  useEffect(() => {
    zoomApi.fit = fit;
    zoomApi.zoomBy = (f: number) => {
      const v = viewRef.current;
      const el = wrapRef.current!;
      const cx = v.x + el.clientWidth / 2 / v.zoom;
      const cy = v.y + el.clientHeight / 2 / v.zoom;
      const zoom = Math.min(4, Math.max(0.1, v.zoom * f));
      setView({ zoom, x: cx - el.clientWidth / 2 / zoom, y: cy - el.clientHeight / 2 / zoom });
    };
    zoomApi.visibleCenter = () => {
      const v = viewRef.current;
      const el = wrapRef.current!;
      const { frame } = getState().project;
      const cx = v.x + el.clientWidth / 2 / v.zoom;
      const cy = v.y + el.clientHeight / 2 / v.zoom;
      return { x: Math.min(Math.max(cx, 0), frame.width), y: Math.min(Math.max(cy, 0), frame.height) };
    };
  }, [fit]);
  useEffect(() => {
    zoomApi.zoom = view.zoom;
    zoomApi.onChange?.();
  }, [view.zoom]);

  const toWorld = (clientX: number, clientY: number): Pt => {
    const rect = svgRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: v.x + (clientX - rect.left) / v.zoom, y: v.y + (clientY - rect.top) / v.zoom };
  };

  // ---- pointer handling ----
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const st = getState();
    if (e.button === 1 || (e.button === 0 && spaceRef.current)) {
      drag.current = { kind: 'pan', startClient: { x: e.clientX, y: e.clientY }, startView: viewRef.current };
      svgRef.current!.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    if (st.editingId) {
      (document.activeElement as HTMLElement | null)?.blur();
    }
    const pt = toWorld(e.clientX, e.clientY);
    const target = e.target as Element;
    svgRef.current!.setPointerCapture(e.pointerId);

    if (st.tool !== 'select') {
      beginGesture();
      if (st.tool === 'freehand') {
        const el = makeElement('freehand', { x: pt.x, y: pt.y }, maxZ() + 1);
        el.points = [0, 0];
        live((p) => editPage(p, (els) => [...els, el]), { selection: [] });
        drag.current = { kind: 'freehand', id: el.id, pts: [pt] };
      } else {
        const start = { x: snapV(pt.x), y: snapV(pt.y) };
        const el = makeElement(st.tool as ElementType, start, maxZ() + 1);
        el.w = 0;
        el.h = 0;
        live((p) => editPage(p, (els) => [...els, el]), { selection: [el.id] });
        drag.current = { kind: 'draw', id: el.id, start, type: st.tool };
      }
      return;
    }

    const handle = target.closest('[data-handle]')?.getAttribute('data-handle') as Handle | null;
    if (handle && st.selection.length === 1) {
      const orig = pageElements().find((x) => x.id === st.selection[0]);
      if (orig) {
        beginGesture();
        drag.current = { kind: 'resize', start: pt, handle, orig };
        return;
      }
    }

    const id = target.closest('[data-id]')?.getAttribute('data-id');
    if (id) {
      let sel = st.selection;
      if (e.shiftKey) {
        if (sel.includes(id)) {
          setState({ selection: sel.filter((s) => s !== id) });
          drag.current = null;
          return;
        }
        sel = [...sel, id];
      } else if (!sel.includes(id)) sel = [id];
      setState({ selection: sel, editingId: null });
      const origins = new Map<string, Pt>();
      for (const el of pageElements()) if (sel.includes(el.id)) origins.set(el.id, { x: el.x, y: el.y });
      beginGesture();
      drag.current = { kind: 'move', start: pt, primary: id, origins, moved: false, clickedId: id, shift: e.shiftKey };
    } else {
      const base = e.shiftKey ? st.selection : [];
      setState({ selection: base, editingId: null });
      drag.current = { kind: 'marquee', start: pt, base };
    }
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    if (d.kind === 'pan') {
      const z = d.startView.zoom;
      setView({ ...d.startView, x: d.startView.x - (e.clientX - d.startClient.x) / z, y: d.startView.y - (e.clientY - d.startClient.y) / z });
      return;
    }
    const pt = toWorld(e.clientX, e.clientY);

    if (d.kind === 'move') {
      const dxRaw = pt.x - d.start.x;
      const dyRaw = pt.y - d.start.y;
      if (!d.moved && Math.hypot(dxRaw, dyRaw) * viewRef.current.zoom < 3) return;
      d.moved = true;
      const o = d.origins.get(d.primary)!;
      const dx = snapV(o.x + dxRaw) - o.x;
      const dy = snapV(o.y + dyRaw) - o.y;
      live((p) =>
        mapElements(p, d.origins.keys(), (el) => {
          const org = d.origins.get(el.id)!;
          return { ...el, x: org.x + dx, y: org.y + dy };
        }),
      );
    } else if (d.kind === 'resize') {
      live((p) => mapElements(p, [d.orig.id], () => resizeEl(d.orig, d.handle, pt.x - d.start.x, pt.y - d.start.y, e.shiftKey)));
    } else if (d.kind === 'draw') {
      const end = { x: snapV(pt.x), y: snapV(pt.y) };
      live((p) =>
        mapElements(p, [d.id], (el) => {
          const x = Math.min(d.start.x, end.x);
          const y = Math.min(d.start.y, end.y);
          const w = Math.abs(end.x - d.start.x);
          const h = Math.abs(end.y - d.start.y);
          if (el.type === 'line' || el.type === 'arrow') {
            const nx = (v: number) => (w ? (v - x) / w : 0);
            const ny = (v: number) => (h ? (v - y) / h : 0);
            return { ...el, x, y, w, h, points: [nx(d.start.x), ny(d.start.y), nx(end.x), ny(end.y)] };
          }
          return { ...el, x, y, w, h };
        }),
      );
    } else if (d.kind === 'freehand') {
      const last = d.pts[d.pts.length - 1];
      if (Math.hypot(pt.x - last.x, pt.y - last.y) < 1.5 / viewRef.current.zoom) return;
      d.pts.push(pt);
      live((p) => mapElements(p, [d.id], (el) => ({ ...el, ...freehandBox(d.pts) })));
    } else if (d.kind === 'marquee') {
      const box = { x: Math.min(d.start.x, pt.x), y: Math.min(d.start.y, pt.y), w: Math.abs(pt.x - d.start.x), h: Math.abs(pt.y - d.start.y) };
      setMarquee(box);
      const hits = pageElements()
        .filter((el) => intersects(box, aabb(el)))
        .map((el) => el.id);
      setState({ selection: Array.from(new Set([...d.base, ...hits])) });
    }
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    try {
      svgRef.current!.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (d.kind === 'move') {
      endGesture();
      if (!d.moved && !d.shift && getState().selection.length > 1) setState({ selection: [d.clickedId] });
    } else if (d.kind === 'resize') {
      endGesture();
    } else if (d.kind === 'draw') {
      const el = pageElements().find((x) => x.id === d.id);
      if (el) {
        const tiny = el.w < 4 && el.h < 4;
        if (tiny) {
          const def = makeElement(el.type, { x: el.x, y: el.y }, el.zIndex);
          live((p) => mapElements(p, [el.id], (x) => ({ ...x, w: def.w, h: def.h, points: def.points })));
        }
      }
      endGesture();
      const editable = el && (el.type === 'text' || el.type === 'sticky-note');
      setState({ tool: 'select', selection: [d.id], editingId: editable ? d.id : null });
    } else if (d.kind === 'freehand') {
      if (d.pts.length < 2) live((p) => editPage(p, (els) => els.filter((x) => x.id !== d.id)));
      endGesture();
    } else if (d.kind === 'marquee') {
      setMarquee(null);
    }
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id');
    if (id) setState({ selection: [id], editingId: id });
  };

  // ---- drag & drop: palette components and image files ----
  const onDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('Files') || e.dataTransfer.types.includes('application/x-wireframe-type')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setDropHover(true);
    }
  };
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDropHover(false);
    const pt = toWorld(e.clientX, e.clientY);
    const type = e.dataTransfer.getData('application/x-wireframe-type') as ElementType;
    if (type) {
      const d = ELEMENT_DEFAULTS[type];
      placeElement(type, { x: snapV(pt.x - d.w / 2), y: snapV(pt.y - d.h / 2) });
      return;
    }
    const files = Array.from(e.dataTransfer.files).filter(isAcceptedImage);
    let offset = 0;
    for (const f of files) {
      await importImageFile(f, { x: pt.x + offset, y: pt.y + offset });
      offset += 24;
    }
    if (!files.length && e.dataTransfer.files.length) alert('Only PNG, JPG, SVG and WebP images can be dropped.');
  };

  // ---- derived overlay data ----
  const selected = useMemo(() => page.elements.filter((e) => selection.includes(e.id)), [page.elements, selection]);
  const single = selected.length === 1 ? selected[0] : null;
  const groupBox = selected.length > 1 ? unionBox(selected.map(aabb)) : null;
  const z = view.zoom;
  const hs = 8 / z;
  const editingEl = editingId ? page.elements.find((e) => e.id === editingId) : undefined;

  const cursor = spaceDown || drag.current?.kind === 'pan' ? 'grab' : tool === 'select' ? 'default' : 'crosshair';
  const ctx = useMemo(() => ({ assetUrl, assets: project.assets }), [project.assets]);

  const vbW = size.w / z || 1;
  const vbH = size.h / z || 1;

  return (
    <div className={'canvas-wrap' + (dropHover ? ' drop-hover' : '')} ref={wrapRef} onDragOver={onDragOver} onDragLeave={() => setDropHover(false)} onDrop={onDrop}>
      <svg
        ref={svgRef}
        className="canvas-svg"
        width={size.w}
        height={size.h}
        viewBox={`${view.x} ${view.y} ${vbW} ${vbH}`}
        style={{ cursor }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
      >
        <defs>
          <pattern id="grid" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
            <path d={`M${GRID} 0 L0 0 0 ${GRID}`} fill="none" stroke="#e8eaed" strokeWidth={0.5 / z} />
          </pattern>
          <filter id="frame-shadow" x="-5%" y="-5%" width="110%" height="110%">
            <feDropShadow dx={0} dy={2 / z} stdDeviation={6 / z} floodOpacity={0.18} />
          </filter>
        </defs>
        <rect x={0} y={0} width={project.frame.width} height={project.frame.height} fill="#fff" filter="url(#frame-shadow)" />
        {gridSnap && z >= 0.5 && (
          <rect x={0} y={0} width={project.frame.width} height={project.frame.height} fill="url(#grid)" pointerEvents="none" />
        )}
        <FrameContent frame={project.frame} elements={page.elements} ctx={ctx} mode="edit" background={false} />
        <rect
          x={0}
          y={0}
          width={project.frame.width}
          height={project.frame.height}
          fill="none"
          stroke="#bdc1c6"
          strokeWidth={1 / z}
          pointerEvents="none"
        />
        <text x={0} y={-8 / z} fontSize={12 / z} fill="#80868b" fontFamily={FONT} pointerEvents="none">
          {project.pages.length > 1 ? `${page.name} · ` : ''}
          {project.name} · {project.frame.width}×{project.frame.height}
        </text>

        {/* selection outlines */}
        {selected.map((el) => (
          <g key={'sel-' + el.id} transform={`translate(${el.x} ${el.y})${el.rotation ? ` rotate(${el.rotation} ${el.w / 2} ${el.h / 2})` : ''}`} pointerEvents="none">
            <rect x={0} y={0} width={Math.max(el.w, 0.5)} height={Math.max(el.h, 0.5)} fill="none" stroke="#1a73e8" strokeWidth={1.5 / z} />
          </g>
        ))}
        {groupBox && (
          <rect
            x={groupBox.x}
            y={groupBox.y}
            width={groupBox.w}
            height={groupBox.h}
            fill="none"
            stroke="#1a73e8"
            strokeDasharray={`${4 / z} ${3 / z}`}
            strokeWidth={1 / z}
            pointerEvents="none"
          />
        )}
        {single && tool === 'select' && !editingId && (
          <g transform={`translate(${single.x} ${single.y})${single.rotation ? ` rotate(${single.rotation} ${single.w / 2} ${single.h / 2})` : ''}`}>
            {HANDLES.map((h) => {
              const hx = h.includes('w') ? 0 : h.includes('e') ? single.w : single.w / 2;
              const hy = h.includes('n') ? 0 : h.includes('s') ? single.h : single.h / 2;
              return (
                <rect
                  key={h}
                  data-handle={h}
                  x={hx - hs / 2}
                  y={hy - hs / 2}
                  width={hs}
                  height={hs}
                  fill="#fff"
                  stroke="#1a73e8"
                  strokeWidth={1.25 / z}
                  style={{ cursor: HANDLE_CURSOR[h] }}
                />
              );
            })}
          </g>
        )}
        {marquee && (
          <rect
            x={marquee.x}
            y={marquee.y}
            width={marquee.w}
            height={marquee.h}
            fill="rgba(26,115,232,0.08)"
            stroke="#1a73e8"
            strokeWidth={1 / z}
            pointerEvents="none"
          />
        )}
      </svg>
      {editingEl && <InlineEditor el={editingEl} view={view} />}
      {dropHover && <div className="drop-hint">Drop to place</div>}
    </div>
  );
}

/** Shared handle for toolbar zoom buttons. */
export const zoomApi: {
  zoom: number;
  fit: () => void;
  zoomBy: (f: number) => void;
  visibleCenter: () => Pt;
  onChange?: () => void;
} = { zoom: 1, fit: () => {}, zoomBy: () => {}, visibleCenter: () => ({ x: 0, y: 0 }) };

function freehandBox(pts: Pt[]) {
  let x1 = Infinity,
    y1 = Infinity,
    x2 = -Infinity,
    y2 = -Infinity;
  for (const p of pts) {
    x1 = Math.min(x1, p.x);
    y1 = Math.min(y1, p.y);
    x2 = Math.max(x2, p.x);
    y2 = Math.max(y2, p.y);
  }
  const w = x2 - x1;
  const h = y2 - y1;
  const points: number[] = [];
  for (const p of pts) points.push(w ? +((p.x - x1) / w).toFixed(4) : 0, h ? +((p.y - y1) / h).toFixed(4) : 0);
  return { x: Math.round(x1), y: Math.round(y1), w: Math.round(w), h: Math.round(h), points };
}

/** Resize in frame axes from a handle drag. Keeps aspect for images (Shift inverts). */
export function resizeEl(o: WElement, handle: Handle, dx: number, dy: number, shift: boolean): WElement {
  let x1 = o.x,
    y1 = o.y,
    x2 = o.x + o.w,
    y2 = o.y + o.h;
  if (handle.includes('w')) x1 = snapV(x1 + dx);
  if (handle.includes('e')) x2 = snapV(x2 + dx);
  if (handle.includes('n')) y1 = snapV(y1 + dy);
  if (handle.includes('s')) y2 = snapV(y2 + dy);

  const lock = (o.type === 'image' ? o.lockAspect !== false : false) !== shift && o.w > 0 && o.h > 0;
  if (lock) {
    const ratio = o.w / o.h;
    const corner = handle.length === 2;
    if (corner || handle === 'e' || handle === 'w') {
      const nw = Math.abs(x2 - x1);
      const nh = nw / ratio;
      if (handle.includes('n')) y1 = y2 - nh * Math.sign(y2 - y1 || 1);
      else if (handle.includes('s') || handle === 'e' || handle === 'w') {
        if (handle === 'e' || handle === 'w') {
          const cy = o.y + o.h / 2;
          y1 = cy - nh / 2;
          y2 = cy + nh / 2;
        } else y2 = y1 + nh * Math.sign(y2 - y1 || 1);
      }
    } else {
      const nh = Math.abs(y2 - y1);
      const nw = nh * ratio;
      const cx = o.x + o.w / 2;
      x1 = cx - nw / 2;
      x2 = cx + nw / 2;
    }
  }

  const flipX = x2 < x1;
  const flipY = y2 < y1;
  const minSize = o.type === 'line' || o.type === 'arrow' || o.type === 'freehand' ? 0 : 4;
  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  const w = Math.max(minSize, Math.abs(x2 - x1));
  const h = Math.max(minSize, Math.abs(y2 - y1));
  let points = o.points;
  if (points && (flipX || flipY)) points = points.map((v, i) => (i % 2 === 0 ? (flipX ? 1 - v : v) : flipY ? 1 - v : v));
  return { ...o, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), points };
}

function InlineEditor({ el, view }: { el: WElement; view: View }) {
  const isItems = ITEM_TYPES.has(el.type);
  const isText = !isItems && TEXT_TYPES.has(el.type);
  const initial = isItems ? (el.items ?? []).join('\n') : isText ? (el.text ?? '') : el.label;
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    if (save && value !== initial) {
      if (isItems) {
        const items = value
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        const patch: Partial<WElement> = { items };
        if (el.type === 'table') patch.cols = Math.max(1, items.length);
        if ((el.selectedIndex ?? 0) >= items.length) patch.selectedIndex = Math.max(el.type === 'accordion' ? -1 : 0, items.length - 1);
        updateElement(el.id, patch);
      } else updateElement(el.id, isText ? { text: value } : { label: value });
    }
    setState({ editingId: null });
  };
  const z = view.zoom;
  // Multi-line types take Enter as a newline (⌘Enter or clicking away commits).
  const multiline = isItems || el.type === 'text' || el.type === 'paragraph' || el.type === 'sticky-note' || el.type === 'textarea' || el.type === 'alert';
  const fontSize = (el.fontSize ?? (el.type === 'sticky-note' ? 13 : 15)) * z;
  return (
    <textarea
      ref={ref}
      className="inline-editor"
      value={value}
      placeholder={isItems ? 'One item per line' : isText ? 'Text' : 'Label'}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') finish(false);
        else if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey) && !e.shiftKey) {
          e.preventDefault();
          finish(true);
        }
      }}
      style={{
        left: (el.x - view.x) * z,
        top: (el.y - view.y) * z,
        width: Math.max(el.w, 120) * z,
        height: Math.max(el.h, isItems ? 96 : 28) * z,
        fontSize: Math.max(11, fontSize),
      }}
    />
  );
}
