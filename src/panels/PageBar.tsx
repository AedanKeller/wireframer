import { useEffect, useRef, useState } from 'react';
import { addPage, deletePage, duplicatePage, movePage, renamePage, switchPage } from '../store/actions';
import { unitName } from '../model/defaults';
import { useStore } from '../store/store';

/** Page tabs above the canvas: switch, add, rename (double-click), and a menu for the rest. */
export function PageBar() {
  const pages = useStore((s) => s.project.pages);
  const pageId = useStore((s) => s.pageId);
  const kind = useStore((s) => s.project.kind);
  const unit = unitName(kind);
  const Unit = unitName(kind, true);
  const isUi = kind === 'ui';
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuFor) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuFor(null);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [menuFor]);

  const act = (fn: () => void) => () => {
    setMenuFor(null);
    fn();
  };

  return (
    <div className="page-bar">
      {pages.map((pg, i) => {
        const active = pg.id === pageId;
        return (
          <div
            key={pg.id}
            className={'page-tab' + (active ? ' active' : '')}
            onClick={() => switchPage(pg.id)}
            onDoubleClick={() => setRenaming(pg.id)}
            title={isUi && i === 0 ? 'Start page · double-click to rename' : 'Double-click to rename'}
          >
            {i === 0 && <span className="start-mark">⌂</span>}
            {renaming === pg.id ? (
              <RenameInput
                initial={pg.name}
                onDone={(name) => {
                  setRenaming(null);
                  if (name !== null && name.trim() && name.trim() !== pg.name) renamePage(pg.id, name.trim());
                }}
              />
            ) : (
              <span className="page-name">{pg.name || `Untitled ${unit}`}</span>
            )}
            {active && renaming !== pg.id && (
              <button
                className="page-menu-btn"
                title="Page options"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuFor(menuFor ? null : pg.id);
                }}
              >
                ▾
              </button>
            )}
            {menuFor === pg.id && (
              <div className="menu-pop page-menu" ref={menuRef} onClick={(e) => e.stopPropagation()}>
                <button className="menu-item" onClick={act(() => setRenaming(pg.id))}>
                  Rename
                </button>
                <button className="menu-item" onClick={act(() => duplicatePage(pg.id))}>
                  Duplicate
                </button>
                <button className="menu-item" disabled={i === 0} onClick={act(() => movePage(pg.id, -1))}>
                  Move left{isUi && i === 1 ? ' (make start page)' : ''}
                </button>
                <button className="menu-item" disabled={i === pages.length - 1} onClick={act(() => movePage(pg.id, 1))}>
                  Move right
                </button>
                <button
                  className="menu-item danger"
                  disabled={pages.length <= 1}
                  onClick={act(() => {
                    if (pg.elements.length && !confirm(`Delete ${unit} “${pg.name}” and its ${pg.elements.length} elements? You can undo this with ⌘Z.`))
                      return;
                    deletePage(pg.id);
                  })}
                >
                  Delete {unit}
                </button>
              </div>
            )}
          </div>
        );
      })}
      <button className="add-page" title={`Add a ${unit}`} onClick={() => addPage()}>
        + {Unit}
      </button>
    </div>
  );
}

function RenameInput({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const [value, setValue] = useState(initial);
  const done = useRef(false);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  return (
    <input
      className="page-rename"
      autoFocus
      value={value}
      onFocus={(e) => e.target.select()}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') finish(value);
        if (e.key === 'Escape') finish(null);
      }}
    />
  );
}
