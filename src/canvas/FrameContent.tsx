import { C, ElementShape, FONT, elementTransform, type RenderCtx } from './renderers/ElementShape';
import type { Frame, WElement } from '../model/types';

interface Props {
  frame: Pick<Frame, 'width' | 'height'>;
  elements: WElement[];
  ctx: RenderCtx;
  /** edit: interactive canvas (badges, data-id); export: static PNG render */
  mode: 'edit' | 'export';
  /** Export-annotated mode: element id → reference number to draw as a tag. */
  refs?: Map<string, number>;
  /** Draw the white frame background (the canvas draws its own, under the grid). */
  background?: boolean;
}

/** The frame and every element, in frame coordinates. Shared by canvas and PNG export. */
export function FrameContent({ frame, elements, ctx, mode, refs, background = true }: Props) {
  const els = [...elements].sort((a, b) => a.zIndex - b.zIndex);
  return (
    <>
      {background && <rect x={0} y={0} width={frame.width} height={frame.height} fill="#fff" />}
      {els.map((el) => (
        <g key={el.id} data-id={mode === 'edit' ? el.id : undefined} transform={elementTransform(el)}>
          <ElementShape el={el} ctx={ctx} />
          {mode === 'edit' && el.behaviors.length > 0 && (
            <g transform={`translate(${Math.max(el.w, 0) - 10} -10)`} style={{ pointerEvents: 'none' }}>
              <rect x={-4} y={0} width={el.behaviors.length > 1 ? 30 : 22} height={20} rx={10} fill="#7c4dff" />
              <text x={el.behaviors.length > 1 ? 11 : 7} y={14} fontSize={12} fill="#fff" fontFamily={FONT} textAnchor="middle">
                ⚡{el.behaviors.length > 1 ? el.behaviors.length : ''}
              </text>
            </g>
          )}
          {mode === 'edit' && !!el.prompt?.trim() && (
            <g
              transform={`translate(${Math.max(el.w, 0) - 10 - (el.behaviors.length ? (el.behaviors.length > 1 ? 36 : 28) : 0) - 26} -10)`}
              style={{ pointerEvents: 'none' }}
            >
              <rect x={0} y={0} width={30} height={20} rx={10} fill="#e8710a" />
              <text x={15} y={14} fontSize={11} fontWeight={700} fill="#fff" fontFamily={FONT} textAnchor="middle">
                AI
              </text>
            </g>
          )}
        </g>
      ))}
      {refs &&
        els
          .filter((el) => refs.has(el.id))
          .map((el) => {
            const label = `#${refs.get(el.id)}`;
            const tw = 8 + label.length * 7;
            // Sit just above the element when there is room, so the tag never covers its content.
            const ty = el.y >= 16 ? el.y - 16 : el.y;
            return (
              <g key={'ref-' + el.id} transform={`translate(${Math.max(0, el.x)} ${ty})`}>
                <rect x={0} y={0} width={tw} height={16} rx={3} fill={C.ref} opacity={0.92} />
                <text x={tw / 2} y={12} fontSize={11} fontWeight={700} fill="#fff" fontFamily={FONT} textAnchor="middle">
                  {label}
                </text>
              </g>
            );
          })}
    </>
  );
}
