import { CONTAINER_TYPES } from '../model/defaults';
import type { Frame, WElement } from '../model/types';
import { aabb, area, boxDistance, center, contains, containsPoint, intersects, type Box } from './geometry';
import { groupRows } from './order';

export const CONTAIN_TOLERANCE = 4;
export const STICKY_ATTACH_DISTANCE = 64;

export interface TreeNode {
  el: WElement;
  box: Box;
  parent: TreeNode | null;
  children: TreeNode[];
  /** Reference number (#n) in depth-first reading order. */
  ref: number;
  /** Ids of siblings sharing this node's visual row (in order), when the row has 2+ items and this node starts it. */
  rowStart?: TreeNode[];
}

export interface Attachment {
  el: WElement;
  box: Box;
  /** Element the sticky / stroke relates to, or null (general). */
  target: TreeNode | null;
}

export interface Analysis {
  roots: TreeNode[];
  /** All tree nodes in reading order (= ref order). */
  ordered: TreeNode[];
  byId: Map<string, TreeNode>;
  stickies: Attachment[];
  freehand: Attachment[];
  /** Non-note elements entirely outside the frame (excluded). */
  offFrame: WElement[];
}

/**
 * Strict total order used to pick parents: bigger area is "larger";
 * for equal areas the element further back (lower zIndex) is the container.
 * A can be B's parent only if key(A) > key(B), which makes cycles impossible.
 */
function compareKey(a: { el: WElement; box: Box }, b: { el: WElement; box: Box }): number {
  const d = area(a.box) - area(b.box);
  if (Math.abs(d) > 1e-6) return d;
  if (a.el.zIndex !== b.el.zIndex) return b.el.zIndex - a.el.zIndex;
  return a.el.id < b.el.id ? 1 : a.el.id > b.el.id ? -1 : 0;
}

export function analyze(project: { frame: Pick<Frame, 'width' | 'height'>; elements: WElement[] }): Analysis {
  const frameBox: Box = { x: 0, y: 0, w: project.frame.width, h: project.frame.height };
  const items = project.elements.map((el) => ({ el, box: aabb(el) }));

  const offFrame: WElement[] = [];
  const treeItems: { el: WElement; box: Box }[] = [];
  const stickyItems: { el: WElement; box: Box }[] = [];
  const freehandItems: { el: WElement; box: Box }[] = [];
  for (const it of items) {
    if (it.el.type === 'sticky-note') stickyItems.push(it); // notes may live beside the frame
    else if (!intersects(frameBox, it.box)) offFrame.push(it.el);
    else if (it.el.type === 'freehand') freehandItems.push(it);
    else treeItems.push(it);
  }

  // --- containment ---
  const nodes = new Map<string, TreeNode>();
  for (const it of treeItems) nodes.set(it.el.id, { el: it.el, box: it.box, parent: null, children: [], ref: 0 });

  for (const b of treeItems) {
    let best: { el: WElement; box: Box } | null = null;
    for (const a of treeItems) {
      if (a === b || !CONTAINER_TYPES.has(a.el.type)) continue;
      if (!contains(a.box, b.box, CONTAIN_TOLERANCE)) continue;
      if (compareKey(a, b) <= 0) continue;
      if (!best || compareKey(a, best) < 0) best = a;
    }
    if (best) nodes.get(b.el.id)!.parent = nodes.get(best.el.id)!;
  }

  const roots: TreeNode[] = [];
  for (const n of nodes.values()) (n.parent ? n.parent.children : roots).push(n);

  // --- reading order + refs ---
  const ordered: TreeNode[] = [];
  const sortLevel = (list: TreeNode[]): TreeNode[] => {
    const rows = groupRows(list, (n) => n.box);
    for (const row of rows) if (row.length > 1) row[0].rowStart = row;
    return rows.flat();
  };
  const visit = (list: TreeNode[]): TreeNode[] => {
    const sorted = sortLevel(list);
    for (const n of sorted) {
      n.ref = ordered.length + 1;
      ordered.push(n);
      n.children = visit(n.children);
    }
    return sorted;
  };
  const sortedRoots = visit(roots);

  // --- sticky notes: containing element, else nearest within threshold ---
  const nodeList = [...nodes.values()];
  const smallest = (cands: TreeNode[]) =>
    cands.reduce<TreeNode | null>((best, n) => (!best || compareKey(n, best) < 0 ? n : best), null);

  const stickies: Attachment[] = stickyItems.map((s) => {
    const c = center(s.box);
    let target = smallest(nodeList.filter((n) => containsPoint(n.box, c.x, c.y)));
    if (!target) {
      let bestD = Infinity;
      for (const n of nodeList) {
        const d = boxDistance(s.box, n.box);
        if (d < bestD || (d === bestD && target && compareKey(n, target) < 0)) {
          bestD = d;
          target = n;
        }
      }
      if (bestD > STICKY_ATTACH_DISTANCE) target = null;
    }
    return { el: s.el, box: s.box, target };
  });
  stickies.sort((a, b) => (a.target?.ref ?? Infinity) - (b.target?.ref ?? Infinity) || a.box.y - b.box.y || a.box.x - b.box.x);

  // --- freehand: smallest element containing the stroke (or its center) ---
  const freehand: Attachment[] = freehandItems
    .map((f) => {
      const c = center(f.box);
      const target =
        smallest(nodeList.filter((n) => contains(n.box, f.box, CONTAIN_TOLERANCE))) ??
        smallest(nodeList.filter((n) => containsPoint(n.box, c.x, c.y)));
      return { el: f.el, box: f.box, target };
    })
    .sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);

  return { roots: sortedRoots, ordered, byId: nodes, stickies, freehand, offFrame };
}
