import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, zoomApi } from './canvas/Canvas';
import { importImageFile, isAcceptedImage } from './canvas/images';
import { downloadBlob, slug } from './export/bundle';
import { LeftPanel } from './panels/LeftPanel';
import { PageBar } from './panels/PageBar';
import { copySpec, ExportDialog, ProjectsDialog } from './panels/Dialogs';
import { RightPanel } from './panels/RightPanel';
import { TopBar } from './panels/TopBar';
import { openProjectZip, saveProjectZip } from './storage/persistence';
import {
  copySelected,
  deleteSelected,
  duplicateSelected,
  nudge,
  paste,
  reorder,
  selectAll,
} from './store/actions';
import { breakCoalesce, getState, redo, setState, undo, type Tool } from './store/store';

const TOOL_KEYS: Record<string, Tool> = {
  v: 'select',
  r: 'rect',
  o: 'ellipse',
  l: 'line',
  a: 'arrow',
  t: 'text',
  p: 'freehand',
  n: 'sticky-note',
};

function isTyping() {
  const a = document.activeElement as HTMLElement | null;
  return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
}

export function App() {
  const [dialog, setDialog] = useState<'export' | 'projects' | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((m) => (m === msg ? null : m)), 2200);
  }, []);

  const saveZip = useCallback(async () => {
    const p = getState().project;
    downloadBlob(await saveProjectZip(p), `${slug(p.name)}.wireframe.zip`);
    toast('Project saved as .zip');
  }, [toast]);

  const doCopySpec = useCallback(async () => {
    toast((await copySpec(getState().project)) ? 'Spec copied to clipboard' : 'Clipboard unavailable');
  }, [toast]);

  // ---- keyboard shortcuts ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === 's') {
        e.preventDefault();
        saveZip();
        return;
      }
      if (mod && k === 'e') {
        e.preventDefault();
        setDialog('export');
        return;
      }
      if (isTyping() || dialog) return;
      const st = getState();
      if (mod && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && k === 'y') {
        e.preventDefault();
        redo();
      } else if (mod && k === 'd') {
        e.preventDefault();
        duplicateSelected();
      } else if (mod && k === 'a') {
        e.preventDefault();
        selectAll();
      } else if (mod && k === 'c') {
        copySelected();
      } else if (mod) {
        return;
      } else if (k === 'delete' || k === 'backspace') {
        e.preventDefault();
        deleteSelected();
      } else if (k === 'escape') {
        setState({ selection: [], tool: 'select', editingId: null });
      } else if (k === 'enter' && st.selection.length === 1) {
        e.preventDefault();
        setState({ editingId: st.selection[0] });
      } else if (k.startsWith('arrow') && st.selection.length) {
        e.preventDefault();
        const step = e.shiftKey ? 8 : 1;
        nudge(k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0, k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0);
      } else if (e.key === ']') {
        reorder(1);
      } else if (e.key === '[') {
        reorder(-1);
      } else if (k === 'g') {
        setState({ gridSnap: !st.gridSnap });
      } else if (e.key === '!' || (e.shiftKey && e.code === 'Digit1')) {
        zoomApi.fit();
      } else if (TOOL_KEYS[k]) {
        setState({ tool: TOOL_KEYS[k], editingId: null });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.startsWith('Arrow')) breakCoalesce();
    };
    // Paste: images from the clipboard, otherwise copied elements.
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping() || dialog) return;
      const files = Array.from(e.clipboardData?.files ?? []).filter(isAcceptedImage);
      e.preventDefault();
      if (files.length) {
        const c = zoomApi.visibleCenter();
        files.forEach((f, i) => importImageFile(f, { x: c.x + i * 24, y: c.y + i * 24 }));
      } else paste();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('paste', onPaste);
    };
  }, [dialog, saveZip]);

  return (
    <div className="app">
      <TopBar
        onProjects={() => setDialog('projects')}
        onOpenZip={() => zipInput.current?.click()}
        onSaveZip={saveZip}
        onExport={() => setDialog('export')}
        onCopySpec={doCopySpec}
      />
      <div className="main">
        <LeftPanel onUploadImage={() => imageInput.current?.click()} />
        <div className="center">
          <PageBar />
          <Canvas />
        </div>
        <RightPanel />
      </div>

      <input
        ref={imageInput}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml,image/webp"
        multiple
        hidden
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          const c = zoomApi.visibleCenter();
          for (const [i, f] of files.entries()) await importImageFile(f, files.length > 1 ? { x: c.x + i * 24, y: c.y + i * 24 } : undefined);
        }}
      />
      <input
        ref={zipInput}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            await openProjectZip(f);
            toast('Project opened');
          } catch (err) {
            alert('Could not open file: ' + (err as Error).message);
          }
        }}
      />

      {dialog === 'export' && <ExportDialog onClose={() => setDialog(null)} toast={toast} />}
      {dialog === 'projects' && <ProjectsDialog onClose={() => setDialog(null)} />}
      {toastMsg && <div className="toast">{toastMsg}</div>}
    </div>
  );
}
