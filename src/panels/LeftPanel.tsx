import type { ReactNode } from 'react';
import { zoomApi } from '../canvas/Canvas';
import { ELEMENT_DEFAULTS, TYPE_NAMES } from '../model/defaults';
import type { ComponentType } from '../model/types';
import { flowPosition, placeElement } from '../store/actions';
import { setState, useStore, type Tool } from '../store/store';

const TOOLS: { tool: Tool; label: string; key: string; icon: ReactNode }[] = [
  { tool: 'select', label: 'Select / move', key: 'V', icon: <path d="M5 3 L5 17 L9 13 L12 19 L14 18 L11 12 L16 12 Z" fill="currentColor" /> },
  { tool: 'rect', label: 'Rectangle', key: 'R', icon: <rect x="3.5" y="5.5" width="15" height="11" fill="none" stroke="currentColor" strokeWidth="1.6" /> },
  { tool: 'ellipse', label: 'Ellipse', key: 'O', icon: <ellipse cx="11" cy="11" rx="7.5" ry="6" fill="none" stroke="currentColor" strokeWidth="1.6" /> },
  { tool: 'line', label: 'Line', key: 'L', icon: <line x1="4" y1="18" x2="18" y2="4" stroke="currentColor" strokeWidth="1.8" /> },
  {
    tool: 'arrow',
    label: 'Arrow',
    key: 'A',
    icon: (
      <>
        <line x1="4" y1="18" x2="16" y2="6" stroke="currentColor" strokeWidth="1.8" />
        <path d="M18 4 L10 6.5 L15.5 12 Z" fill="currentColor" />
      </>
    ),
  },
  { tool: 'text', label: 'Text', key: 'T', icon: <path d="M5 5 H17 M11 5 V18" stroke="currentColor" strokeWidth="2" fill="none" /> },
  { tool: 'freehand', label: 'Freehand pen', key: 'P', icon: <path d="M3 15 C 6 6, 9 18, 12 10 S 17 6, 19 9" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" /> },
  {
    tool: 'sticky-note',
    label: 'Sticky note',
    key: 'N',
    icon: (
      <>
        <path d="M4 4 H18 V13 L13 18 H4 Z" fill="#fff4a8" stroke="currentColor" strokeWidth="1.4" />
        <path d="M13 18 V13 H18" fill="none" stroke="currentColor" strokeWidth="1.4" />
      </>
    ),
  },
];

const PALETTE: ComponentType[] = [
  'navbar',
  'heading',
  'paragraph',
  'button',
  'input',
  'dropdown',
  'card',
  'list-item',
  'carousel',
  'icon',
  'toggle',
  'checkbox',
  'tabbar',
  'modal',
];

function PaletteGlyph({ type }: { type: ComponentType }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.3 } as const;
  switch (type) {
    case 'button':
      return <rect x="3" y="7" width="22" height="10" rx="3" {...s} fill="#dadce0" />;
    case 'input':
      return (
        <>
          <rect x="2" y="7" width="24" height="10" rx="2" {...s} />
          <line x1="5" y1="12" x2="12" y2="12" stroke="#9aa0a6" strokeWidth="1.5" />
        </>
      );
    case 'icon':
      return <circle cx="14" cy="12" r="6" {...s} />;
    case 'navbar':
      return (
        <>
          <rect x="2" y="4" width="24" height="7" {...s} fill="#f1f3f4" />
          <line x1="2" y1="18" x2="26" y2="18" stroke="#dadce0" />
        </>
      );
    case 'tabbar':
      return (
        <>
          <rect x="2" y="13" width="24" height="7" {...s} fill="#f1f3f4" />
          {[6, 11, 16, 21].map((x) => (
            <circle key={x} cx={x + 1} cy="16.5" r="1.5" fill="currentColor" />
          ))}
        </>
      );
    case 'card':
      return <rect x="4" y="4" width="20" height="16" rx="3" {...s} />;
    case 'list-item':
      return (
        <>
          <circle cx="6" cy="12" r="3" {...s} />
          <line x1="11" y1="11" x2="22" y2="11" stroke="currentColor" strokeWidth="1.5" />
          <line x1="2" y1="18" x2="26" y2="18" stroke="#dadce0" />
        </>
      );
    case 'toggle':
      return (
        <>
          <rect x="6" y="8" width="16" height="9" rx="4.5" fill="currentColor" />
          <circle cx="17.5" cy="12.5" r="3" fill="#fff" />
        </>
      );
    case 'checkbox':
      return (
        <>
          <rect x="3" y="8" width="8" height="8" rx="1.5" {...s} />
          <line x1="14" y1="12" x2="25" y2="12" stroke="currentColor" strokeWidth="1.5" />
        </>
      );
    case 'dropdown':
      return (
        <>
          <rect x="2" y="7" width="24" height="10" rx="2" {...s} />
          <path d="M19 11 L21 13 L23 11" {...s} />
        </>
      );
    case 'heading':
      return <text x="14" y="17" fontSize="14" fontWeight="700" textAnchor="middle" fill="currentColor">H</text>;
    case 'paragraph':
      return (
        <>
          {[7, 11, 15].map((y) => (
            <line key={y} x1="3" y1={y} x2={y === 15 ? 17 : 25} y2={y} stroke="currentColor" strokeWidth="1.5" />
          ))}
        </>
      );
    case 'carousel':
      return (
        <>
          <rect x="5" y="4" width="18" height="13" rx="2" {...s} />
          <circle cx="11" cy="20" r="1.2" fill="currentColor" />
          <circle cx="14" cy="20" r="1.2" {...s} />
          <circle cx="17" cy="20" r="1.2" {...s} />
        </>
      );
    case 'modal':
      return (
        <>
          <rect x="5" y="3" width="18" height="18" rx="2.5" {...s} strokeWidth={1.8} />
          <line x1="5" y1="8" x2="23" y2="8" stroke="#9aa0a6" />
        </>
      );
  }
}

export function LeftPanel({ onUploadImage }: { onUploadImage: () => void }) {
  const tool = useStore((s) => s.tool);
  return (
    <aside className="left-panel">
      <div className="section-title">Tools</div>
      <div className="tool-grid">
        {TOOLS.map((t) => (
          <button
            key={t.tool}
            className={'tool-btn' + (tool === t.tool ? ' active' : '')}
            title={`${t.label} (${t.key})`}
            onClick={() => setState({ tool: t.tool, editingId: null })}
          >
            <svg width="22" height="22" viewBox="0 0 22 22">
              {t.icon}
            </svg>
          </button>
        ))}
        <button className="tool-btn" title="Add image (or drop / paste one onto the canvas)" onClick={onUploadImage}>
          <svg width="22" height="22" viewBox="0 0 22 22">
            <rect x="3" y="4" width="16" height="14" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="8" cy="9" r="1.8" fill="currentColor" />
            <path d="M3.5 16 L9 11.5 L12 14 L15 11 L18.5 15" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </div>

      <div className="section-title">Components</div>
      <div className="palette">
        {PALETTE.map((type) => (
          <div
            key={type}
            className="palette-item"
            draggable
            title={`Drag onto the canvas, or click to add ${TYPE_NAMES[type]}`}
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-wireframe-type', type);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onClick={() => {
              const d = ELEMENT_DEFAULTS[type];
              placeElement(type, flowPosition(d.w, d.h, zoomApi.visibleCenter()), { dock: true });
            }}
          >
            <svg width="28" height="24" viewBox="0 0 28 24">
              <PaletteGlyph type={type} />
            </svg>
            <span>{TYPE_NAMES[type]}</span>
          </div>
        ))}
      </div>
      <div className="hint">
        Drag components onto the frame. Drop or paste images directly. Double-click an element to edit its text.
      </div>
    </aside>
  );
}
