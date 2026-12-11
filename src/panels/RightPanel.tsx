import { useMemo, useState } from 'react';
import {
  EFFECT_INFO,
  FONT_SIZE_TYPES,
  ITEM_TYPES,
  SELECTABLE_TYPES,
  VARIANTS,
  makeBehavior,
  STYLE_LABELS,
  unitName,
  TEXT_TYPES,
  TRIGGER_LABELS,
  TYPE_NAMES,
} from '../model/defaults';
import {
  EFFECTS,
  STYLE_PRESETS,
  TRIGGERS,
  type Behavior,
  type ColorMode,
  type Effect,
  type FontVibe,
  type SlideFrom,
  type Speed,
  type StylePreset,
  type WElement,
} from '../model/types';
import { renameAssetFilename } from '../export/assets';
import { elementName } from '../export/spec';
import {
  addBehavior,
  addPage,
  switchPage,
  deleteSelected,
  duplicateSelected,
  removeBehavior,
  updateAsset,
  updateBehavior,
  updateElement,
  updatePage,
  updateTheme,
} from '../store/actions';
import { breakCoalesce, currentPage, setState, useStore, type PanelTab } from '../store/store';

export function RightPanel() {
  const tab = useStore((s) => s.panelTab);
  const selection = useStore((s) => s.selection);
  const elements = useStore((s) => currentPage(s).elements);
  const selected = useMemo(() => elements.filter((e) => selection.includes(e.id)), [elements, selection]);
  const single = selected.length === 1 ? selected[0] : null;
  const tabs: { id: PanelTab; label: string }[] = [
    { id: 'element', label: 'Element' },
    { id: 'behaviors', label: single?.behaviors.length ? `Behaviors · ${single.behaviors.length}` : 'Behaviors' },
    { id: 'theme', label: 'Theme' },
  ];
  return (
    <aside className="right-panel">
      <div className="tabs">
        {tabs.map((t) => (
          <button key={t.id} className={'tab' + (tab === t.id ? ' active' : '')} onClick={() => setState({ panelTab: t.id })}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="panel-body">
        {tab === 'theme' ? (
          <ThemePanel />
        ) : selected.length === 0 ? (
          tab === 'element' ? (
            <PagePanel />
          ) : (
            <div className="empty">Select an element to edit its behaviors.</div>
          )
        ) : !single ? (
          <div className="empty">
            {selected.length} elements selected.
            <div className="row gap">
              <button onClick={() => duplicateSelected()}>Duplicate</button>
              <button className="danger" onClick={deleteSelected}>
                Delete
              </button>
            </div>
          </div>
        ) : tab === 'element' ? (
          <Inspector el={single} />
        ) : (
          <BehaviorsPanel el={single} />
        )}
      </div>
    </aside>
  );
}

// ---------------- shared field helpers ----------------

function Field({ label, children, hint, className }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <label className={'field' + (className ? ' ' + className : '')}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

function Num({ value, onChange, min, step = 1 }: { value: number; onChange: (n: number) => void; min?: number; step?: number }) {
  return (
    <input
      type="number"
      value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
      step={step}
      min={min}
      onChange={(e) => {
        const n = parseFloat(e.target.value);
        if (Number.isFinite(n)) onChange(n);
      }}
      onBlur={breakCoalesce}
    />
  );
}

// ---------------- inspector ----------------

/** Shown when nothing is selected: notes and AI requests for the current page or slide. */
function PagePanel() {
  const page = useStore((s) => currentPage(s));
  const kind = useStore((s) => s.project.kind);
  const Unit = unitName(kind, true);
  const unit = unitName(kind);
  return (
    <div className="page-panel">
      <div className="el-type">
        {Unit}: {page.name || 'Untitled'}
      </div>
      <Field label={`AI request for this ${unit}`} hint={`Applies to the whole ${unit}. E.g. “make this feel calmer”, “add a testimonial section”.`} className="ai-request">
        <textarea
          rows={3}
          value={page.prompt ?? ''}
          placeholder={`Tell the AI what to do with this ${unit}…`}
          onChange={(e) => updatePage(page.id, { prompt: e.target.value }, `${page.id}:prompt`)}
          onBlur={breakCoalesce}
        />
      </Field>
      <Field
        label={kind === 'presentation' ? 'Speaker notes' : `${Unit} notes`}
        hint={kind === 'presentation' ? 'What the presenter says on this slide. Exported as speaker notes.' : `Context about this ${unit} for the implementer (optional).`}
      >
        <textarea rows={kind === 'presentation' ? 6 : 3} value={page.notes ?? ''} onChange={(e) => updatePage(page.id, { notes: e.target.value }, `${page.id}:notes`)} onBlur={breakCoalesce} />
      </Field>
      <div className="muted small">Select an element to edit its label, AI request and properties.</div>
    </div>
  );
}

function Inspector({ el }: { el: WElement }) {
  const assets = useStore((s) => s.project.assets);
  const asset = el.type === 'image' ? assets.find((a) => a.id === el.assetId) : undefined;
  const set = (patch: Partial<WElement>, key: string) => updateElement(el.id, patch, `${el.id}:${key}`);
  const isText = TEXT_TYPES.has(el.type);

  return (
    <div className="inspector">
      <div className="el-type">
        {TYPE_NAMES[el.type]}
        <span className="muted"> · {el.id}</span>
      </div>

      <Field label="Label" hint="Semantic name used in the spec, e.g. “Hero photo”.">
        <input
          value={el.label}
          placeholder={isText && el.text ? `(defaults to text: ${el.text.slice(0, 24)})` : 'Name this element'}
          onChange={(e) => set({ label: e.target.value }, 'label')}
          onBlur={breakCoalesce}
        />
      </Field>

      {isText && (
        <Field label={PLACEHOLDER_TYPES.has(el.type) ? 'Placeholder' : el.type === 'sticky-note' ? 'Note text' : el.type === 'alert' ? 'Message' : 'Text'}>
          <textarea
            rows={el.type === 'paragraph' || el.type === 'sticky-note' || el.type === 'alert' ? 4 : 2}
            value={el.text ?? ''}
            onChange={(e) => set({ text: e.target.value }, 'text')}
            onBlur={breakCoalesce}
          />
        </Field>
      )}

      {ITEM_TYPES.has(el.type) && <ItemsField el={el} />}

      {el.type !== 'sticky-note' && (
        <Field label="AI request" hint="An instruction for the AI, not text on the page. E.g. “make this red”, “use a real photo of a forest”." className="ai-request">
          <textarea
            rows={2}
            value={el.prompt ?? ''}
            placeholder="Tell the AI what to do with this…"
            onChange={(e) => set({ prompt: e.target.value }, 'prompt')}
            onBlur={breakCoalesce}
          />
        </Field>
      )}

      {SELECTABLE_TYPES.has(el.type) && (el.items?.length ?? 0) > 0 && (
        <Field label={el.type === 'accordion' ? 'Expanded section' : 'Selected item'}>
          <select value={el.selectedIndex ?? -1} onChange={(e) => set({ selectedIndex: Number(e.target.value) }, 'sel')}>
            {el.type === 'accordion' && <option value={-1}>None (all collapsed)</option>}
            {el.items!.map((it, i) => (
              <option key={i} value={i}>
                {it}
              </option>
            ))}
          </select>
        </Field>
      )}

      {VARIANTS[el.type] && (
        <Field label={el.type === 'chart' ? 'Chart type' : el.type === 'alert' ? 'Alert type' : 'Style'}>
          <select value={el.variant ?? VARIANTS[el.type]![0]} onChange={(e) => set({ variant: e.target.value }, 'variant')}>
            {VARIANTS[el.type]!.map((v) => (
              <option key={v} value={v}>
                {v[0].toUpperCase() + v.slice(1)}
              </option>
            ))}
          </select>
        </Field>
      )}

      {el.type !== 'sticky-note' && (
        <Field label="Note" hint="Extra intent for the implementer (optional).">
          <textarea rows={2} value={el.note} onChange={(e) => set({ note: e.target.value }, 'note')} onBlur={breakCoalesce} />
        </Field>
      )}

      {asset && (
        <div className="image-box">
          <div className="field-label">Image</div>
          <div className="segmented">
            <button className={asset.role === 'use-as-is' ? 'active' : ''} onClick={() => updateAsset(asset.id, { role: 'use-as-is' })}>
              Use as-is
            </button>
            <button
              className={asset.role === 'reference-only' ? 'active' : ''}
              onClick={() => updateAsset(asset.id, { role: 'reference-only' })}
            >
              Reference only
            </button>
          </div>
          <div className="field-hint">
            {asset.role === 'use-as-is' ? 'The build should use this exact file.' : 'Inspiration: “make something like this”.'}
          </div>
          <FilenameField assetId={asset.id} filename={asset.filename} />
          <div className="muted small">
            {asset.width}×{asset.height}px original · {asset.mimeType}
          </div>
          <label className="check">
            <input type="checkbox" checked={el.lockAspect !== false} onChange={(e) => set({ lockAspect: e.target.checked }, 'lock')} />
            Lock aspect ratio <span className="muted">(Shift while resizing inverts)</span>
          </label>
          <button
            onClick={() => set({ h: Math.round((el.w * asset.height) / asset.width) }, 'reset-aspect')}
            disabled={Math.abs(el.h - (el.w * asset.height) / asset.width) < 1}
          >
            Reset to original aspect
          </button>
        </div>
      )}

      <div className="grid4">
        <Field label="X">
          <Num value={el.x} onChange={(x) => set({ x }, 'x')} />
        </Field>
        <Field label="Y">
          <Num value={el.y} onChange={(y) => set({ y }, 'y')} />
        </Field>
        <Field label="W">
          <Num value={el.w} min={0} onChange={(w) => set(el.type === 'image' && el.lockAspect !== false && el.w ? { w, h: Math.round((w * el.h) / el.w) } : { w }, 'w')} />
        </Field>
        <Field label="H">
          <Num value={el.h} min={0} onChange={(h) => set(el.type === 'image' && el.lockAspect !== false && el.h ? { h, w: Math.round((h * el.w) / el.h) } : { h }, 'h')} />
        </Field>
      </div>
      <div className="grid4">
        <Field label="Rotation°">
          <Num value={el.rotation} onChange={(rotation) => set({ rotation }, 'rot')} />
        </Field>
        {FONT_SIZE_TYPES.has(el.type) && (
          <Field label="Font px">
            <Num value={el.fontSize ?? 16} min={6} onChange={(fontSize) => set({ fontSize }, 'font')} />
          </Field>
        )}
        {el.type === 'carousel' && (
          <Field label="Slides">
            <Num value={el.slideCount ?? 3} min={1} onChange={(slideCount) => set({ slideCount: Math.round(slideCount) }, 'slides')} />
          </Field>
        )}
        {el.type === 'tabbar' && (
          <Field label="Tabs">
            <Num value={el.tabCount ?? 4} min={1} onChange={(tabCount) => set({ tabCount: Math.round(tabCount) }, 'tabs')} />
          </Field>
        )}
        {(el.type === 'slider' || el.type === 'progress') && (
          <Field label="Value %">
            <Num value={el.value ?? 0} min={0} onChange={(value) => set({ value: Math.min(100, Math.round(value)) }, 'value')} />
          </Field>
        )}
        {el.type === 'stepper' && (
          <Field label="Value">
            <Num value={el.value ?? 0} onChange={(value) => set({ value: Math.round(value) }, 'value')} />
          </Field>
        )}
        {(el.type === 'rating' || el.type === 'pagination') && (
          <>
            <Field label={el.type === 'rating' ? 'Stars' : 'Page'}>
              <Num value={el.value ?? 1} min={0} onChange={(value) => set({ value: Math.min(el.count ?? 5, Math.round(value)) }, 'value')} />
            </Field>
            <Field label="Of">
              <Num value={el.count ?? 5} min={1} onChange={(count) => set({ count: Math.round(count) }, 'count')} />
            </Field>
          </>
        )}
        {el.type === 'table' && (
          <Field label="Rows">
            <Num value={el.rows ?? 4} min={1} onChange={(rows) => set({ rows: Math.round(rows) }, 'rows')} />
          </Field>
        )}
        {(el.type === 'line' || el.type === 'arrow' || el.type === 'freehand') && (
          <Field label="Stroke">
            <Num value={el.strokeWidth ?? 2} min={1} onChange={(strokeWidth) => set({ strokeWidth }, 'stroke')} />
          </Field>
        )}
      </div>

      {(el.type === 'toggle' || el.type === 'checkbox' || el.type === 'radio') && (
        <label className="check">
          <input type="checkbox" checked={!!el.checked} onChange={(e) => set({ checked: e.target.checked }, 'checked')} />
          {el.type === 'toggle' ? 'On' : el.type === 'radio' ? 'Selected' : 'Checked'}
        </label>
      )}
      {(el.type === 'icon' || el.type === 'fab') && (
        <Field label="Icon depicts" hint="e.g. search, menu, heart, profile">
          <input value={el.iconHint ?? ''} onChange={(e) => set({ iconHint: e.target.value }, 'icon')} onBlur={breakCoalesce} />
        </Field>
      )}

      <div className="row gap">
        <button onClick={() => setState({ panelTab: 'behaviors' })}>⚡ Behaviors ({el.behaviors.length})</button>
        <button onClick={() => duplicateSelected()}>Duplicate</button>
        <button className="danger" onClick={deleteSelected}>
          Delete
        </button>
      </div>
    </div>
  );
}

const PLACEHOLDER_TYPES: ReadonlySet<string> = new Set(['input', 'search', 'textarea', 'date-picker']);

/** One item per line; a draft keeps blank lines while typing so Enter works. */
function ItemsField({ el }: { el: WElement }) {
  const [draft, setDraft] = useState<string | null>(null);
  const items = el.items ?? [];
  const isTable = el.type === 'table';
  return (
    <Field
      label={isTable ? 'Column headers (one per line)' : el.type === 'accordion' ? 'Section titles (one per line)' : 'Items (one per line)'}
      hint="Or double-click the element on the canvas."
    >
      <textarea
        rows={Math.min(8, Math.max(3, items.length + 1))}
        value={draft ?? items.join('\n')}
        onChange={(e) => {
          setDraft(e.target.value);
          const next = e.target.value
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean);
          const sel = el.selectedIndex ?? 0;
          const patch: Partial<WElement> = { items: next };
          if (isTable) patch.cols = Math.max(1, next.length);
          if (SELECTABLE_TYPES.has(el.type) && sel >= next.length) patch.selectedIndex = Math.max(el.type === 'accordion' ? -1 : 0, next.length - 1);
          updateElement(el.id, patch, `${el.id}:items`);
        }}
        onBlur={() => {
          setDraft(null);
          breakCoalesce();
        }}
      />
    </Field>
  );
}

function FilenameField({ assetId, filename }: { assetId: string; filename: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const assets = useStore((s) => s.project.assets);
  const commitName = () => {
    if (draft === null) return;
    const name = renameAssetFilename(assets, assetId, draft);
    if (name !== filename) updateAsset(assetId, { filename: name });
    setDraft(null);
  };
  return (
    <Field label="File name" hint="Exported as assets/<name>. Sanitized and kept unique.">
      <input
        value={draft ?? filename}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitName}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </Field>
  );
}

// ---------------- behaviors ----------------

function BehaviorsPanel({ el }: { el: WElement }) {
  return (
    <div className="behaviors">
      <div className="el-type">
        {TYPE_NAMES[el.type]} {elementName(el) && <span className="muted">“{elementName(el)}”</span>}
      </div>
      {el.behaviors.length === 0 && <div className="empty small">No behaviors yet. Add a preset or describe what it should do.</div>}
      {el.behaviors.map((b) => (
        <BehaviorCard key={b.id} el={el} b={b} />
      ))}
      <div className="row gap">
        <button className="primary" onClick={() => addBehavior(el.id, makeBehavior(defaultEffectFor(el)))}>
          + Add preset
        </button>
        <button onClick={() => addBehavior(el.id, { ...makeBehavior('custom'), trigger: 'custom' })}>+ Custom (describe)</button>
      </div>
    </div>
  );
}

function defaultEffectFor(el: WElement): Effect {
  if (el.type === 'button' || el.type === 'card') return 'hover-lift';
  if (el.type === 'image') return 'fade-in';
  if (el.type === 'carousel') return 'autoplay-carousel';
  return 'fade-in';
}

function BehaviorCard({ el, b }: { el: WElement; b: Behavior }) {
  const elements = useStore((s) => currentPage(s).elements);
  const info = EFFECT_INFO[b.effect];
  const key = `${el.id}:${b.id}`;
  const set = (patch: Partial<Behavior>, k: string) => updateBehavior(el.id, b.id, patch, `${key}:${k}`);
  const setParam = (patch: Partial<Behavior['params']>, k: string) => set({ params: { ...b.params, ...patch } }, k);
  const modals = elements.filter((e) => e.id !== el.id && (e.type === 'modal' || e.type === 'card' || e.type === 'rect'));
  const isCustomOnly = b.effect === 'custom';

  return (
    <div className="behavior-card">
      <div className="row">
        <select value={b.trigger} onChange={(e) => set({ trigger: e.target.value as Behavior['trigger'] }, 'trigger')}>
          {TRIGGERS.map((t) => (
            <option key={t} value={t}>
              {TRIGGER_LABELS[t]}
            </option>
          ))}
        </select>
        <span className="arrow">→</span>
        <select
          value={b.effect}
          onChange={(e) => {
            const effect = e.target.value as Effect;
            const nextInfo = EFFECT_INFO[effect];
            // Keep the user's trigger unless it was the previous effect's default.
            const trigger = b.trigger === info.trigger && nextInfo.trigger ? nextInfo.trigger : b.trigger;
            set({ effect, trigger, params: { ...nextInfo.defaults } }, 'effect');
          }}
        >
          {EFFECTS.map((f) => (
            <option key={f} value={f}>
              {EFFECT_INFO[f].label}
            </option>
          ))}
        </select>
        <button className="icon-btn" title="Remove behavior" onClick={() => removeBehavior(el.id, b.id)}>
          ×
        </button>
      </div>

      {info.params.length > 0 && (
        <div className="params">
          {info.params.includes('from') && (
            <Field label="From">
              <select value={b.params.from ?? 'bottom'} onChange={(e) => setParam({ from: e.target.value as SlideFrom }, 'from')}>
                {['bottom', 'top', 'left', 'right'].map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </Field>
          )}
          {info.params.includes('speed') && (
            <Field label="Speed">
              <select value={b.params.speed ?? 'slow'} onChange={(e) => setParam({ speed: e.target.value as Speed }, 'speed')}>
                {['slow', 'medium', 'fast'].map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </Field>
          )}
          {info.params.includes('durationMs') && (
            <Field label="Duration ms">
              <Num value={b.params.durationMs ?? 0} min={0} step={50} onChange={(durationMs) => setParam({ durationMs }, 'dur')} />
            </Field>
          )}
          {info.params.includes('delayMs') && (
            <Field label="Delay ms">
              <Num value={b.params.delayMs ?? 0} min={0} step={50} onChange={(delayMs) => setParam({ delayMs }, 'delay')} />
            </Field>
          )}
          {info.params.includes('intervalMs') && (
            <Field label="Every ms">
              <Num value={b.params.intervalMs ?? 4000} min={500} step={500} onChange={(intervalMs) => setParam({ intervalMs }, 'interval')} />
            </Field>
          )}
          {info.params.includes('targetId') && (
            <Field label="Modal">
              <select value={b.params.targetId ?? ''} onChange={(e) => setParam({ targetId: e.target.value || undefined }, 'target')}>
                <option value="">(describe below)</option>
                {modals.map((m) => (
                  <option key={m.id} value={m.id}>
                    {TYPE_NAMES[m.type]} {elementName(m) ? `“${elementName(m)}”` : m.id}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {info.params.includes('targetPageId') && (
            <PagePicker value={b.params} onChange={(patch) => setParam(patch, 'dest')} />
          )}
        </div>
      )}

      <textarea
        rows={isCustomOnly ? 3 : 2}
        placeholder={isCustomOnly ? 'Describe what it should do, e.g. “Pulses gently every few seconds until tapped”' : 'Optional: extra detail for this behavior'}
        value={b.description}
        onChange={(e) => set({ description: e.target.value }, 'desc')}
        onBlur={breakCoalesce}
      />
    </div>
  );
}

/** Navigate target: a page of this project, a new page, or a free-text destination. */
function PagePicker({
  value,
  onChange,
}: {
  value: Behavior['params'];
  onChange: (patch: Partial<Behavior['params']>) => void;
}) {
  const pages = useStore((s) => s.project.pages);
  const pageId = useStore((s) => s.pageId);
  const target = pages.find((p) => p.id === value.targetPageId);
  const [other, setOther] = useState(!target && !!value.targetLabel);
  const selectValue = target ? target.id : other ? '__other' : '';
  return (
    <div className="field page-picker">
      <span className="field-label">Destination page</span>
      <div className="row">
        <select
          value={selectValue}
          onChange={(e) => {
            const v = e.target.value;
            if (v === '__new') {
              const page = addPage(undefined, { stay: true });
              setOther(false);
              onChange({ targetPageId: page.id, targetLabel: '' });
            } else if (v === '__other') {
              setOther(true);
              onChange({ targetPageId: undefined });
            } else {
              setOther(false);
              onChange({ targetPageId: v || undefined, targetLabel: '' });
            }
          }}
        >
          <option value="">Choose a page…</option>
          {pages
            .filter((p) => p.id !== pageId)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || 'Untitled page'}
              </option>
            ))}
          <option value="__new">+ New page</option>
          <option value="__other">Other (type a destination)</option>
        </select>
        {target && (
          <button title={`Open “${target.name}”`} onClick={() => switchPage(target.id)}>
            Open →
          </button>
        )}
      </div>
      {other && !target && (
        <input
          value={value.targetLabel ?? ''}
          placeholder="e.g. Pricing page, or an external site"
          onChange={(e) => onChange({ targetLabel: e.target.value })}
          onBlur={breakCoalesce}
        />
      )}
    </div>
  );
}

// ---------------- theme ----------------

function ThemePanel() {
  const theme = useStore((s) => s.project.theme);
  const toggleStyle = (s: StylePreset) => {
    let styles = theme.styles.includes(s) ? theme.styles.filter((x) => x !== s) : [...theme.styles, s];
    if (styles.length > 2) styles = styles.slice(-2); // keep the two most recent picks
    updateTheme({ styles });
  };
  return (
    <div className="theme">
      <div className="field-hint">The theme is metadata for the AI. The canvas stays a grayscale wireframe.</div>
      <div className="field-label">Style (pick up to 2)</div>
      <div className="chips">
        {STYLE_PRESETS.map((s) => (
          <button key={s} className={'chip' + (theme.styles.includes(s) ? ' active' : '')} onClick={() => toggleStyle(s)}>
            {STYLE_LABELS[s]}
          </button>
        ))}
      </div>

      <div className="grid2">
        <ColorField label="Primary" value={theme.primaryColor} onChange={(v) => updateTheme({ primaryColor: v }, 'primary')} />
        <ColorField label="Accent" value={theme.accentColor} onChange={(v) => updateTheme({ accentColor: v }, 'accent')} />
      </div>

      <div className="field-label">Light / dark</div>
      <div className="segmented">
        {(['light', 'dark', 'either'] as ColorMode[]).map((m) => (
          <button key={m} className={(theme.mode ?? 'either') === m ? 'active' : ''} onClick={() => updateTheme({ mode: m })}>
            {m === 'either' ? 'Either' : m[0].toUpperCase() + m.slice(1)}
          </button>
        ))}
      </div>

      <div className="field-label">Font vibe</div>
      <div className="chips">
        {(['sans', 'serif', 'mono', 'rounded'] as FontVibe[]).map((f) => (
          <button
            key={f}
            className={'chip' + (theme.fontVibe === f ? ' active' : '')}
            onClick={() => updateTheme({ fontVibe: theme.fontVibe === f ? undefined : f })}
            style={{
              fontFamily:
                f === 'serif' ? 'Georgia, serif' : f === 'mono' ? 'ui-monospace, Menlo, monospace' : f === 'rounded' ? 'ui-rounded, "SF Pro Rounded", system-ui' : 'system-ui',
            }}
          >
            {f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      <Field label="Describe the vibe">
        <textarea
          rows={4}
          placeholder="e.g. Calm and airy, lots of whitespace, outdoorsy, premium but friendly"
          value={theme.vibe}
          onChange={(e) => updateTheme({ vibe: e.target.value }, 'vibe')}
          onBlur={breakCoalesce}
        />
      </Field>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value?: string; onChange: (v?: string) => void }) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="row">
        {value ? (
          <>
            <input type="color" value={value} onChange={(e) => onChange(e.target.value)} onBlur={breakCoalesce} />
            <code className="small">{value}</code>
            <button className="icon-btn" title="Clear" onClick={() => onChange(undefined)}>
              ×
            </button>
          </>
        ) : (
          <button onClick={() => onChange(label === 'Primary' ? '#2563eb' : '#f97316')}>Set color</button>
        )}
      </div>
    </div>
  );
}
