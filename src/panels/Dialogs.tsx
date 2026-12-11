import { useEffect, useMemo, useState } from 'react';
import { buildExportZip, downloadBlob, slug } from '../export/bundle';
import { renderFramePng } from '../export/rasterize';
import { buildSpec } from '../export/spec';
import { KIND_INFO, unitName } from '../model/defaults';
import { PROJECT_KINDS, type Project } from '../model/types';
import { createNewProject, deleteProject, listProjects, openProjectById } from '../storage/persistence';
import { useStore } from '../store/store';

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export async function copySpec(project: Project): Promise<boolean> {
  const { markdown } = buildSpec(project);
  try {
    await navigator.clipboard.writeText(markdown);
    return true;
  } catch {
    return false;
  }
}

export function ExportDialog({ onClose, toast }: { onClose: () => void; toast: (s: string) => void }) {
  const project = useStore((s) => s.project);
  const currentPageId = useStore((s) => s.pageId);
  const spec = useMemo(() => buildSpec(project), [project]);
  const [previewPageId, setPreviewPageId] = useState(currentPageId);
  const ps = spec.pages.find((p) => p.page.id === previewPageId) ?? spec.pages[0];
  const [preview, setPreview] = useState<string | null>(null);
  const [annotated, setAnnotated] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    renderFramePng(project, ps.page, annotated ? ps.refs : undefined)
      .then((b) => {
        if (cancelled) return;
        url = URL.createObjectURL(b);
        setPreview(url);
      })
      .catch((e) => console.error(e));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [project, ps, annotated]);

  const download = async () => {
    setBusy(true);
    try {
      const { blob, warnings } = await buildExportZip(project);
      downloadBlob(blob, `${slug(project.name)}-ai-bundle.zip`);
      toast(warnings.length ? `Exported with ${warnings.length} warning(s)` : 'Exported AI bundle');
    } catch (e) {
      alert('Export failed: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Export for AI" onClose={onClose} wide>
      <div className="export-body">
        <div className="export-preview">
          <div className="row between">
            {spec.pages.length > 1 ? (
              <select className="preview-page" value={ps.page.id} onChange={(e) => setPreviewPageId(e.target.value)}>
                {spec.pages.map((p) => (
                  <option key={p.page.id} value={p.page.id}>
                    {p.index}. {p.page.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="field-label">{annotated ? ps.annotatedImage : ps.image}</span>
            )}
            <label className="check small">
              <input type="checkbox" checked={annotated} onChange={(e) => setAnnotated(e.target.checked)} /> show #refs
            </label>
          </div>
          {preview ? <img src={preview} alt="Wireframe preview" /> : <div className="empty">Rendering…</div>}
        </div>
        <div className="export-spec">
          <span className="field-label">spec.md</span>
          <pre>{spec.markdown}</pre>
        </div>
      </div>
      {spec.warnings.length > 0 && (
        <ul className="warnings">
          {spec.warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}
      <div className="modal-foot">
        <span className="muted small">
          Mode: <b>{project.fidelity === 'exact' ? 'Exact' : 'Liberty'}</b> · Bundle:{' '}
          {spec.pages.length > 1 ? `wireframes/ (${spec.pages.length} ${unitName(project.kind)}s × 2 images)` : 'wireframe.png · wireframe-annotated.png'} ·
          spec.md · design.json · assets/ ({spec.assetPaths.size} file{spec.assetPaths.size === 1 ? '' : 's'})
        </span>
        <div className="spacer" />
        <button
          onClick={async () => {
            toast((await copySpec(project)) ? 'Spec copied to clipboard' : 'Clipboard unavailable');
          }}
        >
          Copy spec
        </button>
        <button className="primary" disabled={busy} onClick={download}>
          {busy ? 'Building…' : 'Download .zip'}
        </button>
      </div>
    </Modal>
  );
}

export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const current = useStore((s) => s.project.id);
  const [list, setList] = useState<Project[] | null>(null);
  const refresh = () => listProjects().then(setList);
  useEffect(() => {
    refresh();
  }, []);
  return (
    <Modal title="Projects" onClose={onClose}>
      <div className="project-list">
        {!list && <div className="empty">Loading…</div>}
        {list?.map((p) => (
          <div key={p.id} className={'project-row' + (p.id === current ? ' current' : '')}>
            <div>
              <div>{p.name || 'Untitled'}</div>
              <div className="muted small">
                {KIND_INFO[p.kind ?? 'ui'].label} · {p.pages?.length ?? 1} {unitName(p.kind ?? 'ui')}{(p.pages?.length ?? 1) === 1 ? '' : 's'} · {(p.pages ?? []).reduce((n, pg) => n + pg.elements.length, 0)} elements · {p.frame.width}×{p.frame.height} · {new Date(p.updatedAt).toLocaleString()}
              </div>
            </div>
            <div className="row gap">
              {p.id !== current && (
                <button
                  onClick={async () => {
                    await openProjectById(p.id);
                    onClose();
                  }}
                >
                  Open
                </button>
              )}
              <button
                className="danger"
                onClick={async () => {
                  if (!confirm(`Delete “${p.name}” permanently? This cannot be undone.`)) return;
                  await deleteProject(p.id);
                  refresh();
                }}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="modal-foot">
        <span className="muted small">New:</span>
        <div className="new-kinds">
          {PROJECT_KINDS.map((k) => (
            <button
              key={k}
              className={k === 'ui' ? 'primary' : ''}
              onClick={async () => {
                await createNewProject(k);
                onClose();
              }}
            >
              {KIND_INFO[k].label}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
