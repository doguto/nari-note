export interface LayoutNode {
  id: number;
  label: string;
  positionCount: number;
  // 行き止まりの手順の先。ノードとしては描かない
  isStub: boolean;
}

export interface LayoutEdge {
  from: number;
  to: number;
  labelWidth: number;
  labelHeight: number;
}

export interface PlacedNode<N extends LayoutNode> {
  node: N;
  x: number;
  y: number;
  width: number;
}

export interface PlacedEdge<E extends LayoutEdge> {
  edge: E;
  path: string;
  // 手のラベルを並べる縦の通り道
  lane: { x: number; top: number; bottom: number };
}

export interface GraphLayout<N extends LayoutNode, E extends LayoutEdge> {
  nodes: PlacedNode<N>[];
  edges: PlacedEdge<E>[];
  width: number;
  height: number;
}

export const NODE_HEIGHT = 30;
const CHAR_WIDTH = 13;
const COUNT_WIDTH = 26;
const MIN_WIDTH = 72;
const COLUMN_GAP = 28;
const PADDING = 24;
// ノードとラベルの間で、線が横に走る帯の高さ
const BAND = 24;
const TRACK = 8;
const RADIUS = 8;

// 段 l のノードは行 2l、段 l へ入る辺のラベルは行 2l-1 を占める
interface Box {
  row: number;
  left: number;
  right: number;
}

interface Subtree {
  boxes: Box[];
  // 部分木の根を 0 としたときの、中の要素の横位置
  xs: Map<string, number>;
}

type Point = [number, number];

function nodeWidth(node: LayoutNode): number {
  if (!node.label) return 0;
  return node.label.length * CHAR_WIDTH + 24 + (node.positionCount > 1 ? COUNT_WIDTH : 0);
}

function roundedPath(points: Point[]): string {
  const corners = points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
  let d = `M ${corners[0][0]} ${corners[0][1]}`;
  for (let i = 1; i < corners.length; i++) {
    const [x, y] = corners[i];
    const next = corners[i + 1];
    if (!next) {
      d += ` L ${x} ${y}`;
      continue;
    }
    const [px, py] = corners[i - 1];
    const before = Math.hypot(x - px, y - py);
    const after = Math.hypot(next[0] - x, next[1] - y);
    const r = Math.min(RADIUS, before / 2, after / 2);
    d += ` L ${x - ((x - px) / before) * r} ${y - ((y - py) / before) * r}`;
    d += ` Q ${x} ${y}, ${x + ((next[0] - x) / after) * r} ${y + ((next[1] - y) / after) * r}`;
  }
  return d;
}

// 開始から最も長い道のりを段にする。合流する辺が必ず下へ向かい、上へ戻るのは循環する辺だけになる
function assignLayers<E extends LayoutEdge>(outgoing: Map<number, E[]>, rootId: number) {
  const backEdges = new Set<E>();
  const visiting = new Set<number>();
  const seen = new Set<number>();
  const done: number[] = [];
  const visit = (id: number) => {
    seen.add(id);
    visiting.add(id);
    for (const e of outgoing.get(id) ?? []) {
      if (visiting.has(e.to)) backEdges.add(e);
      else if (!seen.has(e.to)) visit(e.to);
    }
    visiting.delete(id);
    done.push(id);
  };
  visit(rootId);

  const layer = new Map<number, number>(done.map((id) => [id, 0]));
  for (const id of done.reverse()) {
    for (const e of outgoing.get(id) ?? []) {
      if (!backEdges.has(e)) layer.set(e.to, Math.max(layer.get(e.to)!, layer.get(id)! + 1));
    }
  }
  return { layer, backEdges };
}

// 部分木を重ならないところまで寄せて並べ、親を子の中央に置く。
// 木に含めない合流の辺も、線とラベルの通り道として葉の場所を取る
export function layoutGraph<N extends LayoutNode, E extends LayoutEdge>(nodes: N[], edges: E[], rootId: number): GraphLayout<N, E> {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const outgoing = new Map<number, E[]>();
  for (const e of edges) outgoing.set(e.from, [...(outgoing.get(e.from) ?? []), e]);

  const { layer, backEdges } = assignLayers(outgoing, rootId);
  const reachable = edges.filter((e) => layer.has(e.from));
  const treeEdge = new Map<number, E>();
  for (const e of reachable) {
    if (!backEdges.has(e) && !treeEdge.has(e.to) && layer.get(e.to) === layer.get(e.from)! + 1) treeEdge.set(e.to, e);
  }
  const isTree = (e: E) => treeEdge.get(e.to) === e;
  const edgeKey = new Map(edges.map((e, i) => [e, `e${i}`]));

  const pathFromRoot = (id: number) => {
    const path = [id];
    for (let e = treeEdge.get(id); e; e = treeEdge.get(e.from)) path.unshift(e.from);
    return path;
  };
  const preorder = new Map<number, number>();
  const assignPreorder = (id: number) => {
    preorder.set(id, preorder.size);
    for (const e of outgoing.get(id) ?? []) if (isTree(e)) assignPreorder(e.to);
  };
  assignPreorder(rootId);

  // 合流の辺は、行き先のある側に寄せて線の交差を減らす
  const childrenOf = (id: number): E[] => {
    const all = (outgoing.get(id) ?? []).filter((e) => !backEdges.has(e));
    const result = all.filter(isTree);
    for (const e of all.filter((edge) => !isTree(edge))) {
      const via = pathFromRoot(e.to);
      const index = result.findIndex((c) => isTree(c) && via.includes(c.to));
      if (index >= 0) result.splice(index + 1, 0, e);
      else if (preorder.get(e.to)! < preorder.get(id)!) result.unshift(e);
      else result.push(e);
    }
    return result;
  };

  const build = (id: number): Subtree => {
    const l = layer.get(id)!;
    const boxes: Box[] = [];
    const xs = new Map<string, number>();
    const placed: number[] = [];
    for (const e of childrenOf(id)) {
      const half = Math.max(MIN_WIDTH, e.labelWidth) / 2;
      const child: Subtree = isTree(e) ? build(e.to) : { boxes: [], xs: new Map([[edgeKey.get(e)!, 0]]) };
      const lastRow = isTree(e) ? 2 * l + 1 : 2 * layer.get(e.to)! - 1;
      for (let row = 2 * l + 1; row <= lastRow; row++) child.boxes.push({ row, left: -half, right: half });

      let shift = placed.length ? -Infinity : 0;
      for (const b of child.boxes) {
        for (const other of boxes) if (other.row === b.row) shift = Math.max(shift, other.right + COLUMN_GAP - b.left);
      }
      placed.push(shift);
      for (const b of child.boxes) boxes.push({ row: b.row, left: b.left + shift, right: b.right + shift });
      child.xs.forEach((x, key) => xs.set(key, x + shift));
    }
    const center = placed.length ? (placed[0] + placed[placed.length - 1]) / 2 : 0;
    for (const b of boxes) {
      b.left -= center;
      b.right -= center;
    }
    xs.forEach((x, key) => xs.set(key, x - center));
    xs.set(`n${id}`, 0);
    const node = nodeById.get(id)!;
    if (!node.isStub) {
      const half = Math.max(MIN_WIDTH, nodeWidth(node)) / 2;
      boxes.push({ row: 2 * l, left: -half, right: half });
    }
    return { boxes, xs };
  };
  const tree = build(rootId);
  const offset = PADDING - Math.min(...tree.boxes.map((b) => b.left));
  const contentRight = Math.max(...tree.boxes.map((b) => b.right)) + offset;
  const xOf = (key: string) => tree.xs.get(key)! + offset;

  // 行き先や出元の違う横線が同じ高さに重ならないよう、段の間ごとに高さを割り当てる。
  // 段の間 g は段 g の真上で、入る横線は下の帯、戻る辺が出る横線は上の帯を通る
  const layerCount = Math.max(...layer.values()) + 1;
  const entries: number[][] = Array.from({ length: layerCount + 1 }, () => []);
  const exits: E[][] = Array.from({ length: layerCount + 1 }, () => []);
  const labelHeights = new Array<number>(layerCount + 1).fill(0);
  for (const e of reachable) {
    const from = layer.get(e.from)!;
    const to = layer.get(e.to)!;
    if (backEdges.has(e)) exits[from + 1].push(e);
    else labelHeights[from + 1] = Math.max(labelHeights[from + 1], e.labelHeight);
    if (!isTree(e) && !entries[to].includes(e.to)) entries[to].push(e.to);
  }
  const bandTop = exits.map((list) => BAND + list.length * TRACK);
  const bandBottom = entries.map((list) => BAND + Math.max(0, list.length - 1) * TRACK);

  const layerY: number[] = [];
  let y = PADDING + (entries[0].length ? bandBottom[0] : 0);
  for (let l = 0; l < layerCount; l++) {
    if (l > 0) y += bandTop[l] + labelHeights[l] + bandBottom[l];
    layerY.push(y + NODE_HEIGHT / 2);
    y += NODE_HEIGHT;
  }
  const bottom = y + (exits[layerCount].length ? bandTop[layerCount] : 0);
  const gapTop = (g: number) => layerY[g - 1] + NODE_HEIGHT / 2;
  const gapBottom = (g: number) => layerY[g] - NODE_HEIGHT / 2;
  const entryY = (id: number) => {
    const g = layer.get(id)!;
    return gapBottom(g) - BAND / 2 - entries[g].indexOf(id) * TRACK;
  };

  const placedNodes = nodes
    .filter((n) => layer.has(n.id))
    .map((node): PlacedNode<N> => ({ node, x: xOf(`n${node.id}`), y: layerY[layer.get(node.id)!], width: nodeWidth(node) }));
  const byId = new Map(placedNodes.map((p) => [p.node.id, p]));

  let right = contentRight;
  const placedEdges = reachable.map((edge): PlacedEdge<E> => {
    const a = byId.get(edge.from)!;
    const b = byId.get(edge.to)!;
    const g = layer.get(edge.from)! + 1;
    const start: Point = [a.x, a.width > 0 ? a.y + NODE_HEIGHT / 2 : a.y];
    const end: Point = [b.x, b.width > 0 ? b.y - NODE_HEIGHT / 2 : b.y];

    if (backEdges.has(edge)) {
      const exit = gapTop(g) + BAND / 2 + (exits[g].indexOf(edge) + 1) * TRACK;
      const entry = entryY(edge.to);
      const x = right + COLUMN_GAP + edge.labelWidth / 2;
      right = x + edge.labelWidth / 2;
      const middle = (exit + entry) / 2;
      const half = Math.max(edge.labelHeight, exit - entry - BAND * 2) / 2;
      return {
        edge,
        path: roundedPath([start, [a.x, exit], [x, exit], [x, entry], [b.x, entry], end]),
        lane: { x, top: middle - half, bottom: middle + half },
      };
    }

    const x = isTree(edge) ? b.x : xOf(edgeKey.get(edge)!);
    const top = gapTop(g) + bandTop[g];
    const last = layer.get(edge.to)!;
    const lane = { x, top, bottom: gapBottom(last) - bandBottom[last] };
    const branch: Point[] = [start, [a.x, gapTop(g) + BAND / 2], [x, gapTop(g) + BAND / 2]];
    if (b.node.isStub) return { edge, path: roundedPath([...branch, [x, top + edge.labelHeight]]), lane };
    const merge: Point[] = isTree(edge) ? [] : [[x, entryY(edge.to)], [b.x, entryY(edge.to)]];
    return { edge, path: roundedPath([...branch, ...merge, end]), lane };
  });

  return { nodes: placedNodes, edges: placedEdges, width: right + PADDING, height: bottom + PADDING };
}
