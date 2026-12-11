import { useEffect, useReducer, useRef, useState } from 'react';
import { zoomApi } from '../canvas/Canvas';
import { FRAME_PRESETS, frameFromPreset, KIND_INFO } from '../model/defaults';
import { PROJECT_KINDS, type FramePreset, type ProjectKind } from '../model/types';
import { renameProject, setFidelity, setFrame, setKind } from '../store/actions';
import { breakCoalesce, getState, redo, setState, undo, useStore } from '../store/store';

interface Props {
  onProjects: () => void;
  onOpenZip: () => void;
  onSaveZip: () => void;
  onExport: () => void;
  onCopySpec: () => void;
}

export function TopBar({ onProjects, onOpenZip, onSaveZip, onExport, onCopySpec }: Props) {
  const name = useStore((s) => s.project.name);
  const frame = useStore((s) => s.project.frame);
  const kind = useStore((s) => s.project.kind);
  const fidelity = useStore((s) => s.project.fidelity);
  const canUndo = useStore((s) => s.canUndo);
  const canRedo = useStore((s) => s.canRedo);
  const gridSnap = useStore((s) => s.gridSnap);
  const [, rerender] = useReducer((x) => x + 1, 0);
  useEffect(() => {
    zoomApi.onChange = rerender;
    return () => {
      zoomApi.onChange = undefined;
    };
  }, []);

  return (
    <header className="topbar">
      <div className="brand">▢ Wireframer</div>
      <input
        className="name-input"
        value={name}
        onChange={(e) => renameProject(e.target.value)}
        onBlur={breakCoalesce}
        title="Project name"
      />
      <FileMenu onProjects={onProjects} onOpenZip={onOpenZip} onSaveZip={onSaveZip} />
      <div className="divider" />
      <button className="icon-btn" disabled={!canUndo} onClick={undo} title="Undo (⌘Z)">
        ↶
      </button>
      <button className="icon-btn" disabled={!canRedo} onClick={redo} title="Redo (⇧⌘Z)">
        ↷
      </button>
      <div className="divider" />
      <select value={kind} title="What you are designing" onChange={(e) => setKind(e.target.value as ProjectKind)}>
        {PROJECT_KINDS.map((k) => (
          <option key={k} value={k}>
            {KIND_INFO[k].label}
          </option>
        ))}
      </select>
      <select
        value={frame.preset}
        title="Frame size"
        onChange={(e) => {
          const preset = e.target.value as FramePreset;
          setFrame(frameFromPreset(preset, { width: frame.width, height: frame.height }));
        }}
      >
        {KIND_INFO[kind].presets.map((k) => (
          <option key={k} value={k}>
            {FRAME_PRESETS[k].label} {FRAME_PRESETS[k].width}×{FRAME_PRESETS[k].height}
          </option>
        ))}
        <option value="custom">Custom…</option>
      </select>
      {frame.preset === 'custom' && (
        <span className="custom-size">
          <SizeInput value={frame.width} onCommit={(width) => setFrame({ ...frame, width })} />×
          <SizeInput value={frame.height} onCommit={(height) => setFrame({ ...frame, height })} />
        </span>
      )}
      <button className={'toggle-btn' + (gridSnap ? ' active' : '')} onClick={() => setState({ gridSnap: !getState().gridSnap })} title="8px grid snapping (G)">
        # Grid
      </button>
      <div className="zoom">
        <button className="icon-btn" onClick={() => zoomApi.zoomBy(1 / 1.2)} title="Zoom out">
          −
        </button>
        <button className="zoom-label" onClick={() => zoomApi.fit()} title="Fit frame (⇧1)">
          {Math.round(zoomApi.zoom * 100)}%
        </button>
        <button className="icon-btn" onClick={() => zoomApi.zoomBy(1.2)} title="Zoom in">
          +
        </button>
      </div>
      <div className="spacer" />
      <div className="segmented fidelity" role="group" aria-label="How literally the AI should follow the wireframe">
        <button
          className={fidelity === 'exact' ? 'active' : ''}
          onClick={() => fidelity !== 'exact' && setFidelity('exact')}
          title="Exact: the AI follows the wireframe as drawn (positions, sizes, copy) with minimal changes"
        >
          Exact
        </button>
        <button
          className={fidelity === 'liberty' ? 'active' : ''}
          onClick={() => fidelity !== 'liberty' && setFidelity('liberty')}
          title="Liberty: the wireframe is the idea; the AI fleshes it out and improves the layout and copy"
        >
          Liberty
        </button>
      </div>
      <button onClick={onCopySpec} title="Copy spec.md to clipboard">
        Copy spec
      </button>
      <button className="primary" onClick={onExport} title="Export for AI (⌘E)">
        Export for AI
      </button>
    </header>
  );
}

function SizeInput({ value, onCommit }: { value: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const n = Math.round(parseFloat(draft));
    if (Number.isFinite(n) && n >= 100 && n <= 5000 && n !== value) onCommit(n);
    else setDraft(String(value));
  };
  return (
    <input
      className="size-input"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  );
}

function FileMenu({ onProjects, onOpenZip, onSaveZip }: Pick<Props, 'onProjects' | 'onOpenZip' | 'onSaveZip'>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  const item = (label: string, fn: () => void, hint?: string) => (
    <button
      className="menu-item"
      onClick={() => {
        setOpen(false);
        fn();
      }}
    >
      {label}
      {hint && <span className="muted">{hint}</span>}
    </button>
  );
  return (
    <div className="menu" ref={ref}>
      <button onClick={() => setOpen(!open)}>File ▾</button>
      {open && (
        <div className="menu-pop">
          {item('Projects…', onProjects)}
          {item('Open .zip…', onOpenZip)}
          {item('Save as .zip', onSaveZip, '⌘S')}
        </div>
      )}
    </div>
  );
}
