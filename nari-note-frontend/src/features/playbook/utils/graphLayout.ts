import type { ElkExtendedEdge, ElkNode, ElkPoint } from 'elkjs/lib/elk-api';
import type { PlaybookNodeSize } from '@/lib/api/types';

export interface LayoutNode {
  id: number;
  label: string;
  positionCount: number;
  size: PlaybookNodeSize;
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
  height: number;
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

// 札の幅は文字数から見積もるので、文字の大きさと 1 文字の幅をそろえる
export const NODE_DIMENSIONS: Record<PlaybookNodeSize, { height: number; fontSize: number; countFontSize: number; charWidth: number; countWidth: number }> = {
  small: { height: 30, fontSize: 13, countFontSize: 10, charWidth: 13, countWidth: 26 },
  medium: { height: 40, fontSize: 17, countFontSize: 12, charWidth: 17, countWidth: 30 },
  large: { height: 52, fontSize: 22, countFontSize: 14, charWidth: 22, countWidth: 36 },
};
const RADIUS = 8;

const LAYOUT_OPTIONS = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.padding': '[top=24,left=24,bottom=24,right=24]',
  'elk.spacing.nodeNode': '28',
  'elk.spacing.edgeNode': '14',
  'elk.spacing.edgeEdge': '8',
  'elk.layered.spacing.nodeNodeBetweenLayers': '20',
  'elk.layered.spacing.edgeNodeBetweenLayers': '12',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '8',
  // 同じノードに出入りする線を 1 点にまとめ、枝分かれ・合流として見せる
  'elk.layered.mergeEdges': 'true',
  // 局面を移るたびに並びが入れ替わらないよう、交差が増えない範囲で登録順を保つ
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
};

type Point = [number, number];

let elkPromise: Promise<{ layout: (graph: ElkNode) => Promise<ElkNode> }> | undefined;

// 1.6MB あるので、グラフを描くときに初めて読み込む
function loadElk() {
  // 読み込みに失敗した Promise を残すと、ページを開き直すまで描けなくなるので、次に描くときに読み直す
  elkPromise ??= import('elkjs/lib/elk.bundled.js')
    .then(({ default: ELK }) => new ELK())
    .catch((error: unknown) => {
      elkPromise = undefined;
      throw error;
    });
  return elkPromise;
}

function nodeWidth(node: LayoutNode): number {
  if (!node.label) return 0;
  const { charWidth, countWidth } = NODE_DIMENSIONS[node.size];
  return node.label.length * charWidth + 24 + (node.positionCount > 1 ? countWidth : 0);
}

function nodeHeight(node: LayoutNode): number {
  return node.label ? NODE_DIMENSIONS[node.size].height : 0;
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

// 開始から辿って循環する辺を見つける。ELK には向きを逆にして渡し、上へ戻る線にする
function findBackEdges<E extends LayoutEdge>(outgoing: Map<number, E[]>, rootId: number) {
  const backEdges = new Set<E>();
  const visiting = new Set<number>();
  const reachable = new Set<number>();
  const visit = (id: number) => {
    reachable.add(id);
    visiting.add(id);
    for (const e of outgoing.get(id) ?? []) {
      if (visiting.has(e.to)) backEdges.add(e);
      else if (!reachable.has(e.to)) visit(e.to);
    }
    visiting.delete(id);
  };
  visit(rootId);
  return { backEdges, reachable };
}

function sectionPoints(edge: ElkExtendedEdge | undefined): Point[] {
  const section = edge?.sections?.[0];
  if (!section) return [];
  const points: ElkPoint[] = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint];
  return points.map((p) => [p.x, p.y]);
}

// ELK で並べた後に札が伸びても、並べ直さずに下をずらして収めるための配置
export interface BaseLayout<N extends LayoutNode> {
  nodes: PlacedNode<N>[];
  edges: { index: number; labelHeight: number; points: Point[]; lane: PlacedEdge<LayoutEdge>['lane']; isOpen: boolean }[];
  width: number;
  height: number;
}

// 辺の手のラベルも 1 つのノードとして並べ、線はその中央を縦に通す
export async function layoutGraph<N extends LayoutNode, E extends LayoutEdge>(nodes: N[], edges: E[], rootId: number): Promise<BaseLayout<N>> {
  const outgoing = new Map<number, E[]>();
  for (const e of edges) outgoing.set(e.from, [...(outgoing.get(e.from) ?? []), e]);
  const { backEdges, reachable } = findBackEdges(outgoing, rootId);
  const shownNodes = nodes.filter((n) => reachable.has(n.id));
  const nodeById = new Map(shownNodes.map((n) => [n.id, n]));
  const shownEdges = edges.map((edge, index) => ({ edge, index })).filter(({ edge: e }) => reachable.has(e.from) && nodeById.has(e.to));

  const nodeKey = (id: number) => `n${id}`;
  const children: ElkNode[] = shownNodes
    .filter((n) => !n.isStub)
    .map((n) => ({
      id: nodeKey(n.id),
      width: nodeWidth(n),
      height: nodeHeight(n),
      layoutOptions: n.id === rootId ? { 'elk.layered.layering.layerConstraint': 'FIRST' } : undefined,
    }));
  const elkEdges: ElkExtendedEdge[] = [];
  shownEdges.forEach(({ edge: e }, i) => {
    const label = `l${i}`;
    const width = e.labelWidth;
    const height = e.labelHeight;
    children.push({
      id: label,
      width,
      height,
      layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
      ports: [
        { id: `${label}t`, x: width / 2, y: 0, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'NORTH' } },
        { id: `${label}b`, x: width / 2, y: height, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'SOUTH' } },
      ],
    });
    const from = nodeKey(e.from);
    const to = nodeKey(e.to);
    if (backEdges.has(e)) {
      elkEdges.push({ id: `${label}a`, sources: [`${label}b`], targets: [from] });
      elkEdges.push({ id: `${label}z`, sources: [to], targets: [`${label}t`] });
    } else {
      elkEdges.push({ id: `${label}a`, sources: [from], targets: [`${label}t`] });
      if (!nodeById.get(e.to)!.isStub) elkEdges.push({ id: `${label}z`, sources: [`${label}b`], targets: [to] });
    }
  });

  const elk = await loadElk();
  const result = await elk.layout({ id: 'root', layoutOptions: LAYOUT_OPTIONS, children, edges: elkEdges });
  const shapes = new Map((result.children ?? []).map((c) => [c.id, c]));
  const routes = new Map((result.edges ?? []).map((e) => [e.id, e as ElkExtendedEdge]));

  const placedEdges = shownEdges.map(({ edge, index }, i): BaseLayout<N>['edges'][number] => {
    const label = shapes.get(`l${i}`)!;
    const lane = { x: label.x! + label.width! / 2, top: label.y!, bottom: label.y! + label.height! };
    const first = sectionPoints(routes.get(`l${i}a`));
    const last = sectionPoints(routes.get(`l${i}z`));
    const points = backEdges.has(edge) ? [...first.reverse(), ...last.reverse()] : [...first, ...last];
    return { index, labelHeight: edge.labelHeight, points, lane, isOpen: !routes.has(`l${i}z`) };
  });
  const placedNodes = shownNodes.map((node) => {
    const shape = shapes.get(nodeKey(node.id));
    if (!shape) return { node, x: 0, y: 0, width: 0, height: 0 };
    return { node, x: shape.x! + shape.width! / 2, y: shape.y! + shape.height! / 2, width: shape.width!, height: shape.height! };
  });

  return { nodes: placedNodes, edges: placedEdges, width: result.width!, height: result.height! };
}

// 札が並べたときより高くなった辺は、その札の段より下をすべて伸びた分だけ下げる。横の並びは変えない
export function expandLabels<N extends LayoutNode, E extends LayoutEdge>(base: BaseLayout<N>, edges: E[]): GraphLayout<N, E> {
  const spans = [
    ...base.nodes.filter((p) => p.height > 0).map((p) => [p.y - p.height / 2, p.y + p.height / 2]),
    ...base.edges.map((p) => [p.lane.top, p.lane.bottom]),
  ];
  // 札と同じ段に並ぶ形の下端まで下げる位置を広げ、形の途中で上下に分かれないようにする
  const belowRow = (y: number) => {
    let line = y;
    for (let moved = true; moved; ) {
      moved = false;
      for (const [top, bottom] of spans) {
        if (top < line && bottom > line) {
          line = bottom;
          moved = true;
        }
      }
    }
    return line;
  };
  const growth = new Map<number, number>();
  const shifts: [number, number][] = [];
  for (const p of base.edges) {
    const extra = edges[p.index].labelHeight - p.labelHeight;
    if (extra <= 0) continue;
    growth.set(p.index, extra);
    shifts.push([belowRow(p.lane.bottom), extra]);
  }
  const shift = (y: number) => shifts.reduce((sum, [line, extra]) => (y > line ? sum + extra : sum), 0);

  const placedEdges = base.edges.map((p): PlacedEdge<E> => {
    const lane = { x: p.lane.x, top: p.lane.top + shift(p.lane.top), bottom: p.lane.bottom + shift(p.lane.bottom) + (growth.get(p.index) ?? 0) };
    const points = p.points.map(([x, y]): Point => [x, y + shift(y)]);
    if (p.isOpen) points.push([lane.x, lane.bottom]);
    return { edge: edges[p.index], path: roundedPath(points), lane };
  });
  const stubLane = new Map(placedEdges.filter((_, i) => base.edges[i].isOpen).map((p) => [p.edge.to, p.lane]));
  const placedNodes = base.nodes.map(({ node, x, y, width, height }): PlacedNode<N> => {
    const lane = node.isStub ? stubLane.get(node.id) : undefined;
    return lane ? { node, x: lane.x, y: lane.bottom, width: 0, height: 0 } : { node, x, y: y + shift(y), width, height };
  });

  return { nodes: placedNodes, edges: placedEdges, width: base.width, height: base.height + shifts.reduce((sum, [, extra]) => sum + extra, 0) };
}
