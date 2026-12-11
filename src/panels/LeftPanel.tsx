import { useState, type ReactNode } from 'react';
import { zoomApi } from '../canvas/Canvas';
import { ELEMENT_DEFAULTS, PALETTE_NAMES, TYPE_NAMES } from '../model/defaults';
import type { ComponentType, ProjectKind } from '../model/types';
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

type Category = { name: string; types: ComponentType[] };

const UI_CATEGORIES: Category[] = [
  { name: 'Layout', types: ['navbar', 'tabbar', 'sidebar', 'footer', 'card', 'modal', 'bottom-sheet', 'divider', 'accordion'] },
  { name: 'Text', types: ['heading', 'paragraph', 'link', 'logo', 'badge', 'chip'] },
  { name: 'Inputs', types: ['button', 'search', 'input', 'textarea', 'dropdown', 'checkbox', 'radio', 'toggle', 'slider', 'stepper', 'segmented', 'date-picker', 'file-upload', 'fab'] },
  { name: 'Navigation', types: ['tabs', 'breadcrumb', 'pagination', 'menu'] },
  { name: 'Media', types: ['image-placeholder', 'carousel', 'video', 'map', 'avatar', 'icon'] },
  { name: 'Data', types: ['list-item', 'table', 'chart', 'rating'] },
  { name: 'Feedback', types: ['alert', 'toast', 'tooltip', 'progress', 'spinner', 'skeleton'] },
];

const DOC_CATEGORIES: Category[] = [
  { name: 'Text', types: ['heading', 'paragraph', 'bullet-list', 'numbered-list', 'quote', 'caption', 'code-block', 'link'] },
  { name: 'Page', types: ['page-header', 'page-footer', 'page-number', 'toc', 'divider', 'logo'] },
  { name: 'Figures & data', types: ['image-placeholder', 'chart', 'table', 'stat', 'alert', 'card'] },
];

const SLIDE_CATEGORIES: Category[] = [
  { name: 'Text', types: ['heading', 'paragraph', 'bullet-list', 'numbered-list', 'stat', 'quote', 'caption', 'code-block'] },
  { name: 'Media & data', types: ['image-placeholder', 'chart', 'table', 'video', 'icon', 'avatar', 'map'] },
  { name: 'Slide', types: ['logo', 'page-number', 'page-footer', 'divider', 'card', 'chip', 'button'] },
];

const CATEGORIES_BY_KIND: Record<ProjectKind, Category[]> = { ui: UI_CATEGORIES, document: DOC_CATEGORIES, presentation: SLIDE_CATEGORIES };
const ALL_TYPES = [...new Set([...UI_CATEGORIES, ...DOC_CATEGORIES].flatMap((c) => c.types))];

/** Extra words the palette filter matches on, beyond the display names. */
const SEARCH_ALIASES: Partial<Record<ComponentType, string>> = {
  search: 'find query lookup',
  navbar: 'header top bar app bar',
  tabbar: 'bottom navigation',
  sidebar: 'drawer nav rail',
  modal: 'dialog popup',
  'bottom-sheet': 'drawer action sheet',
  divider: 'separator rule hr',
  accordion: 'collapse expand faq disclosure',
  dropdown: 'select picker combobox',
  toggle: 'switch',
  slider: 'range',
  stepper: 'quantity counter number',
  segmented: 'button group toggle group',
  'date-picker': 'calendar time',
  'file-upload': 'dropzone attach',
  fab: 'floating action button plus',
  chip: 'tag pill filter',
  badge: 'label count pill',
  'image-placeholder': 'photo picture hero banner',
  video: 'player media',
  avatar: 'profile user photo',
  table: 'grid data rows',
  chart: 'graph bar line pie analytics',
  rating: 'stars review',
  alert: 'banner notice warning error',
  toast: 'snackbar notification',
  tooltip: 'hint popover',
  progress: 'loading bar',
  spinner: 'loading loader',
  skeleton: 'loading placeholder shimmer',
  menu: 'context menu popover dropdown list',
  pagination: 'pager pages',
  link: 'anchor hyperlink',
  'list-item': 'row cell',
  'bullet-list': 'bullets points unordered ul',
  'numbered-list': 'ordered steps ol',
  quote: 'blockquote pull quote testimonial callout',
  caption: 'figure label small print',
  stat: 'big number kpi metric figure statistic',
  'code-block': 'snippet monospace pre',
  toc: 'table of contents outline index',
  'page-header': 'running header top',
  'page-footer': 'running footer bottom',
  'page-number': 'slide number folio',
};

const paletteName = (t: ComponentType) => PALETTE_NAMES[t] ?? TYPE_NAMES[t];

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
    case 'bullet-list':
    case 'numbered-list':
      return (
        <>
          {[7, 12, 17].map((y, i) =>
            type === 'bullet-list' ? (
              <circle key={y} cx="5" cy={y} r="1.5" fill="currentColor" />
            ) : (
              <text key={y} x="3" y={y + 2.5} fontSize="6.5" fontWeight="700" fill="currentColor">
                {i + 1}
              </text>
            ),
          )}
          {[7, 12, 17].map((y) => (
            <line key={'l' + y} x1="10" y1={y} x2={y === 17 ? 20 : 25} y2={y} stroke="currentColor" strokeWidth="1.4" />
          ))}
        </>
      );
    case 'quote':
      return (
        <>
          <rect x="4" y="5" width="2" height="14" rx="1" fill="currentColor" />
          <path d="M10 9 H24 M10 13 H22 M10 17 H18" stroke="currentColor" strokeWidth="1.4" />
        </>
      );
    case 'caption':
      return (
        <>
          <rect x="4" y="3" width="20" height="12" {...s} fill="#f1f3f4" />
          <line x1="6" y1="19" x2="20" y2="19" stroke="#9aa0a6" strokeWidth="1.3" />
        </>
      );
    case 'stat':
      return (
        <>
          <text x="3" y="15" fontSize="13" fontWeight="800" fill="currentColor">42</text>
          <line x1="3" y1="20" x2="20" y2="20" stroke="#9aa0a6" strokeWidth="1.3" />
        </>
      );
    case 'code-block':
      return (
        <>
          <rect x="2" y="4" width="24" height="16" rx="2" {...s} fill="#f1f3f4" />
          <path d="M9 9 L6 12 L9 15 M19 9 L22 12 L19 15 M15 8 L13 16" {...s} />
        </>
      );
    case 'toc':
      return (
        <>
          {[6, 11, 16].map((y) => (
            <g key={y}>
              <line x1="3" y1={y} x2="12" y2={y} stroke="currentColor" strokeWidth="1.4" />
              <line x1="14" y1={y} x2="21" y2={y} stroke="#9aa0a6" strokeDasharray="1 2" />
              <line x1="23" y1={y} x2="25" y2={y} stroke="currentColor" strokeWidth="1.4" />
            </g>
          ))}
        </>
      );
    case 'page-header':
    case 'page-footer': {
      const top = type === 'page-header';
      return (
        <>
          <rect x="5" y="2" width="18" height="20" rx="1" {...s} />
          <line x1="8" y1={top ? 5.5 : 18.5} x2="17" y2={top ? 5.5 : 18.5} stroke="currentColor" strokeWidth="1.6" />
          <line x1="5" y1={top ? 8 : 16} x2="23" y2={top ? 8 : 16} stroke="#dadce0" />
        </>
      );
    }
    case 'page-number':
      return (
        <>
          <rect x="5" y="2" width="18" height="20" rx="1" {...s} />
          <text x="20" y="19.5" fontSize="6" fontWeight="700" textAnchor="end" fill="currentColor">
            1
          </text>
        </>
      );
    case 'search':
      return (
        <>
          <rect x="2" y="7" width="24" height="10" rx="5" {...s} />
          <circle cx="8" cy="11.5" r="2.4" {...s} />
          <line x1="9.8" y1="13.3" x2="11.4" y2="14.9" stroke="currentColor" strokeWidth="1.3" />
        </>
      );
    case 'textarea':
      return (
        <>
          <rect x="3" y="4" width="22" height="16" rx="2" {...s} />
          <line x1="6" y1="9" x2="18" y2="9" stroke="#9aa0a6" strokeWidth="1.5" />
          <path d="M21 18 L23 16" {...s} />
        </>
      );
    case 'radio':
      return (
        <>
          <circle cx="7" cy="12" r="4" {...s} />
          <circle cx="7" cy="12" r="1.8" fill="currentColor" />
          <line x1="14" y1="12" x2="25" y2="12" stroke="currentColor" strokeWidth="1.5" />
        </>
      );
    case 'slider':
      return (
        <>
          <line x1="3" y1="12" x2="25" y2="12" stroke="#dadce0" strokeWidth="2" />
          <line x1="3" y1="12" x2="15" y2="12" stroke="currentColor" strokeWidth="2" />
          <circle cx="15" cy="12" r="3.5" {...s} fill="#fff" />
        </>
      );
    case 'stepper':
      return (
        <>
          <rect x="2" y="7" width="24" height="10" rx="2" {...s} />
          <line x1="9" y1="7" x2="9" y2="17" stroke="#dadce0" />
          <line x1="19" y1="7" x2="19" y2="17" stroke="#dadce0" />
          <path d="M4 12 H7 M21 12 H24 M22.5 10.5 V13.5" stroke="currentColor" strokeWidth="1.2" />
        </>
      );
    case 'segmented':
      return (
        <>
          <rect x="2" y="7" width="24" height="10" rx="5" {...s} fill="#f1f3f4" />
          <rect x="3.5" y="8.5" width="10" height="7" rx="3.5" {...s} fill="#fff" />
        </>
      );
    case 'date-picker':
      return (
        <>
          <rect x="6" y="5" width="16" height="15" rx="2" {...s} />
          <line x1="6" y1="10" x2="22" y2="10" stroke="currentColor" strokeWidth="1.3" />
          <path d="M10 3 V7 M18 3 V7" {...s} />
        </>
      );
    case 'file-upload':
      return (
        <>
          <rect x="3" y="4" width="22" height="16" rx="3" {...s} strokeDasharray="3 2" />
          <path d="M14 15 V8 M11 10.5 L14 7.5 L17 10.5" {...s} />
        </>
      );
    case 'fab':
      return (
        <>
          <circle cx="14" cy="12" r="7" fill="currentColor" />
          <path d="M14 8.5 V15.5 M10.5 12 H17.5" stroke="#fff" strokeWidth="1.6" />
        </>
      );
    case 'link':
      return (
        <>
          <text x="14" y="14" fontSize="9" textAnchor="middle" fill="currentColor" fontWeight="600">link</text>
          <line x1="6" y1="16.5" x2="22" y2="16.5" stroke="currentColor" />
        </>
      );
    case 'tabs':
      return (
        <>
          <line x1="2" y1="16" x2="26" y2="16" stroke="#dadce0" />
          <path d="M4 11 H10 M12 11 H18 M20 11 H25" stroke="currentColor" strokeWidth="1.3" />
          <line x1="3" y1="16" x2="11" y2="16" stroke="currentColor" strokeWidth="2" />
        </>
      );
    case 'breadcrumb':
      return (
        <>
          <path d="M2 12 H7 M12 12 H16 M21 12 H26" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8.5 10 L10.5 12 L8.5 14 M17.5 10 L19.5 12 L17.5 14" {...s} />
        </>
      );
    case 'pagination':
      return (
        <>
          {[3, 10, 17].map((x, i) => (
            <rect key={x} x={x} y="8" width="7" height="8" rx="1.5" {...s} fill={i === 0 ? 'currentColor' : 'none'} />
          ))}
        </>
      );
    case 'menu':
      return (
        <>
          <rect x="5" y="3" width="18" height="18" rx="2.5" {...s} />
          <path d="M8 8 H19 M8 12 H17 M8 16 H18" stroke="currentColor" strokeWidth="1.3" />
        </>
      );
    case 'sidebar':
      return (
        <>
          <rect x="2" y="3" width="24" height="18" rx="1.5" {...s} />
          <rect x="2" y="3" width="8" height="18" fill="#f1f3f4" stroke="currentColor" strokeWidth="1.3" />
          <path d="M4 8 H8 M4 11.5 H8 M4 15 H8" stroke="currentColor" />
        </>
      );
    case 'footer':
      return (
        <>
          <line x1="2" y1="6" x2="26" y2="6" stroke="#dadce0" />
          <rect x="2" y="13" width="24" height="8" {...s} fill="#f1f3f4" />
        </>
      );
    case 'bottom-sheet':
      return (
        <>
          <path d="M3 21 V12 Q3 9 6 9 H22 Q25 9 25 12 V21" {...s} />
          <line x1="11.5" y1="11.5" x2="16.5" y2="11.5" stroke="currentColor" strokeWidth="1.5" />
        </>
      );
    case 'divider':
      return <line x1="2" y1="12" x2="26" y2="12" stroke="currentColor" strokeWidth="1.4" />;
    case 'accordion':
      return (
        <>
          <rect x="3" y="4" width="22" height="16" rx="2" {...s} />
          <line x1="3" y1="9.5" x2="25" y2="9.5" stroke="#dadce0" />
          <line x1="3" y1="15" x2="25" y2="15" stroke="#dadce0" />
          <path d="M19.5 6 L21 7.5 L22.5 6" {...s} />
        </>
      );
    case 'avatar':
      return (
        <>
          <circle cx="14" cy="12" r="8" {...s} />
          <circle cx="14" cy="10" r="2.6" fill="currentColor" />
          <path d="M9 17.5 Q14 12.5 19 17.5" fill="currentColor" />
        </>
      );
    case 'badge':
      return (
        <>
          <rect x="6" y="8" width="16" height="8" rx="4" fill="currentColor" />
          <line x1="10" y1="12" x2="18" y2="12" stroke="#fff" strokeWidth="1.4" />
        </>
      );
    case 'chip':
      return (
        <>
          <rect x="4" y="7" width="20" height="10" rx="5" {...s} fill="#f1f3f4" />
          <line x1="9" y1="12" x2="19" y2="12" stroke="currentColor" strokeWidth="1.4" />
        </>
      );
    case 'logo':
      return (
        <>
          <rect x="3" y="7" width="10" height="10" rx="2.5" fill="currentColor" />
          <line x1="16" y1="12" x2="25" y2="12" stroke="currentColor" strokeWidth="2.4" />
        </>
      );
    case 'image-placeholder':
      return (
        <>
          <rect x="3" y="4" width="22" height="16" {...s} fill="#f1f3f4" />
          <path d="M3 4 L25 20 M25 4 L3 20" stroke="#9aa0a6" />
        </>
      );
    case 'video':
      return (
        <>
          <rect x="3" y="4" width="22" height="16" rx="2" fill="currentColor" />
          <path d="M12 8.5 L17.5 12 L12 15.5 Z" fill="#fff" />
        </>
      );
    case 'map':
      return (
        <>
          <rect x="3" y="4" width="22" height="16" rx="2" {...s} fill="#e8eae6" />
          <path d="M3 13 Q14 8 25 15" stroke="#fff" strokeWidth="2" fill="none" />
          <path d="M14 13 C11 9.5 11 6.5 14 6.5 C17 6.5 17 9.5 14 13 Z" fill="currentColor" />
        </>
      );
    case 'chart':
      return (
        <>
          <path d="M4 4 V20 H24" {...s} />
          <rect x="7" y="13" width="3" height="7" fill="currentColor" />
          <rect x="12" y="9" width="3" height="11" fill="currentColor" />
          <rect x="17" y="11" width="3" height="9" fill="currentColor" />
        </>
      );
    case 'table':
      return (
        <>
          <rect x="3" y="4" width="22" height="16" {...s} />
          <rect x="3" y="4" width="22" height="4" fill="#dadce0" />
          <path d="M3 12 H25 M3 16 H25 M10.3 4 V20 M17.6 4 V20" stroke="#9aa0a6" strokeWidth="0.8" />
        </>
      );
    case 'progress':
      return (
        <>
          <rect x="3" y="10" width="22" height="4" rx="2" fill="#dadce0" />
          <rect x="3" y="10" width="14" height="4" rx="2" fill="currentColor" />
        </>
      );
    case 'spinner':
      return (
        <>
          <circle cx="14" cy="12" r="6" fill="none" stroke="#dadce0" strokeWidth="2" />
          <path d="M14 6 A6 6 0 0 1 20 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'rating':
      return (
        <>
          {[6, 14, 22].map((x, i) => (
            <path
              key={x}
              d={`M${x} 8 L${x + 1.2} 10.8 L${x + 4} 11 L${x + 1.8} 12.9 L${x + 2.5} 15.8 L${x} 14.2 L${x - 2.5} 15.8 L${x - 1.8} 12.9 L${x - 4} 11 L${x - 1.2} 10.8 Z`}
              fill={i < 2 ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="0.9"
            />
          ))}
        </>
      );
    case 'alert':
      return (
        <>
          <rect x="2" y="6" width="24" height="12" rx="2" {...s} fill="#f1f3f4" />
          <circle cx="7" cy="12" r="2.5" fill="currentColor" />
          <line x1="12" y1="12" x2="23" y2="12" stroke="currentColor" strokeWidth="1.3" />
        </>
      );
    case 'toast':
      return (
        <>
          <rect x="3" y="12" width="22" height="8" rx="4" fill="currentColor" />
          <line x1="7" y1="16" x2="17" y2="16" stroke="#fff" strokeWidth="1.3" />
        </>
      );
    case 'tooltip':
      return (
        <>
          <rect x="4" y="4" width="20" height="10" rx="2" fill="currentColor" />
          <path d="M11 14 L14 18 L17 14 Z" fill="currentColor" />
        </>
      );
    case 'skeleton':
      return (
        <>
          <circle cx="7" cy="12" r="4" fill="#dadce0" />
          <rect x="13" y="8" width="12" height="3" rx="1.5" fill="#dadce0" />
          <rect x="13" y="13" width="8" height="3" rx="1.5" fill="#dadce0" />
        </>
      );
  }
}

export function LeftPanel({ onUploadImage }: { onUploadImage: () => void }) {
  const tool = useStore((s) => s.tool);
  const kind = useStore((s) => s.project.kind);
  const [filter, setFilter] = useState('');
  const q = filter.trim().toLowerCase();
  const primary = CATEGORIES_BY_KIND[kind];
  const shown = new Set(primary.flatMap((c) => c.types));
  // Everything not in this kind's own categories stays one click away.
  const more: Category = { name: 'More components', types: ALL_TYPES.filter((t) => !shown.has(t)) };
  const all = more.types.length ? [...primary, more] : primary;
  const groups = q
    ? all
        .map((c) => ({
          ...c,
          types: c.types.filter((t) => {
            const hay = `${paletteName(t)} ${TYPE_NAMES[t]} ${t} ${c.name} ${SEARCH_ALIASES[t] ?? ''}`.toLowerCase();
            return q.split(/\s+/).every((w) => hay.includes(w));
          }),
        }))
        .filter((c) => c.types.length)
    : primary;
  const add = (type: ComponentType) => {
    const d = ELEMENT_DEFAULTS[type];
    placeElement(type, flowPosition(d.w, d.h, zoomApi.visibleCenter()), { dock: true });
  };
  const item = (type: ComponentType) => (
    <div
      key={type}
      className="palette-item"
      draggable
      title={`${TYPE_NAMES[type]}: drag onto the canvas, or click to add`}
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-wireframe-type', type);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={() => add(type)}
    >
      <svg width="28" height="24" viewBox="0 0 28 24">
        <PaletteGlyph type={type} />
      </svg>
      <span>{paletteName(type)}</span>
    </div>
  );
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
      <input
        className="palette-filter"
        type="search"
        placeholder="Filter components…"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setFilter('');
          if (e.key === 'Enter' && groups[0]?.types[0]) add(groups[0].types[0]);
        }}
      />
      <div className="palette-scroll">
        {groups.map((g) => (
          <div key={g.name}>
            <div className="palette-cat">{g.name}</div>
            <div className="palette">
              {g.types.map(item)}
            </div>
          </div>
        ))}
        {!q && more.types.length > 0 && (
          <details className="palette-more">
            <summary>
              {kind === 'ui' ? 'Document & slide components' : 'More components'} ({more.types.length})
            </summary>
            <div className="palette">{more.types.map(item)}</div>
          </details>
        )}
        {groups.length === 0 && <div className="hint">No component matches “{filter}”.</div>}
        <div className="hint">
          Drag components onto the frame. Drop or paste images directly. Double-click an element to edit its text.
        </div>
      </div>
    </aside>
  );
}
