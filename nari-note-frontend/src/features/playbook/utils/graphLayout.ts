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
  // 線が分かれる・合わさる点。線の交差と見分けられるよう点を描く。同じノードへの合流・同じノードからの分岐は 1 点にまとめる
  junctions: Point[];
}

export type Point = [number, number];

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
  'elk.layered.spacing.edgeNodeBetweenLayers': '20',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '8',
  // 同じノードに出入りする線を 1 点にまとめ、枝分かれ・合流として見せる
  'elk.layered.mergeEdges': 'true',
  // 局面を移るたびに並びが入れ替わらないよう、交差が増えない範囲で登録順を保つ
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
  'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
};
// 列は序盤の図の中に箱として置くので、箱の上端に大ノードが来るよう上の余白を無くす
const COLUMN_PADDING = '[top=0,left=24,bottom=0,right=24]';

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

const distinctPoints = (points: Point[]) => points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);

// 角を丸める半径。短い辺では辺の半分まで小さくする
function cornerRadius(corners: Point[], i: number): number {
  const [x, y] = corners[i];
  const [px, py] = corners[i - 1];
  const [nx, ny] = corners[i + 1];
  return Math.min(RADIUS, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2);
}

function roundedPath(points: Point[]): string {
  const corners = distinctPoints(points);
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
    const r = cornerRadius(corners, i);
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
  edges: {
    index: number;
    labelHeight: number;
    points: Point[];
    lane: PlacedEdge<LayoutEdge>['lane'];
    isOpen: boolean;
  }[];
  width: number;
  height: number;
}

type IndexedEdge<E> = { edge: E; index: number };

interface ElkResult<N extends LayoutNode> extends BaseLayout<N> {
  boxes: Map<number, { x: number; y: number }>;
}

// 大ノードから先で、ほかの手順と合流せず外へも出ない範囲を求める。大ノードは戦型などの大きなくくりなので、この範囲を 1 列にまとめる
function findColumns<N extends LayoutNode, E extends LayoutEdge>(nodes: N[], edges: E[], rootId: number): Map<number, Set<number>> {
  const incoming = new Map<number, number[]>();
  for (const e of edges) incoming.set(e.to, [...(incoming.get(e.to) ?? []), e.from]);
  const columns = new Map<number, Set<number>>();
  for (const head of nodes.filter((n) => n.size === 'large' && n.id !== rootId)) {
    const region = new Set([head.id]);
    for (let grown = true; grown; ) {
      grown = false;
      for (const e of edges) {
        if (!region.has(e.from) || region.has(e.to) || e.to === rootId) continue;
        if ((incoming.get(e.to) ?? []).every((from) => region.has(from))) {
          region.add(e.to);
          grown = true;
        }
      }
    }
    if (edges.some((e) => region.has(e.from) && !region.has(e.to))) continue;
    columns.set(head.id, region);
  }
  // 列の中にある大ノードは、外側の列の一部として並べる
  for (const [head] of columns) {
    if ([...columns].some(([other, region]) => other !== head && region.has(head))) columns.delete(head);
  }
  return columns;
}

// 辺の手のラベルも 1 つのノードとして並べ、線はその中央を縦に通す。boxes の大ノードへの辺は、その列の箱の上端に着ける
async function runElk<N extends LayoutNode, E extends LayoutEdge>(
  nodes: N[],
  edges: IndexedEdge<E>[],
  rootId: number,
  backEdges: Set<E>,
  isStub: (id: number) => boolean,
  boxes: Map<number, { width: number; height: number; portX: number }>,
  padding?: string,
): Promise<ElkResult<N>> {
  const nodeKey = (id: number) => (boxes.has(id) ? `c${id}p` : `n${id}`);
  const children: ElkNode[] = nodes
    .filter((n) => !n.isStub)
    .map((n) => ({
      id: nodeKey(n.id),
      width: nodeWidth(n),
      height: nodeHeight(n),
      layoutOptions: n.id === rootId ? { 'elk.layered.layering.layerConstraint': 'FIRST' } : undefined,
    }));
  for (const [id, box] of boxes) {
    children.push({
      id: `c${id}`,
      width: box.width,
      height: box.height,
      // 戦型の列を最後の段にそろえ、横に並べる
      layoutOptions: { 'elk.portConstraints': 'FIXED_POS', 'elk.layered.layering.layerConstraint': 'LAST' },
      ports: [{ id: `c${id}p`, x: box.portX, y: 0, width: 0, height: 0, layoutOptions: { 'elk.port.side': 'NORTH' } }],
    });
  }
  const elkEdges: ElkExtendedEdge[] = [];
  edges.forEach(({ edge: e }, i) => {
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
      if (!isStub(e.to)) elkEdges.push({ id: `${label}z`, sources: [`${label}b`], targets: [to] });
    }
  });

  const elk = await loadElk();
  const layoutOptions = padding ? { ...LAYOUT_OPTIONS, 'elk.padding': padding } : LAYOUT_OPTIONS;
  const result = await elk.layout({ id: 'root', layoutOptions, children, edges: elkEdges });
  const shapes = new Map((result.children ?? []).map((c) => [c.id, c]));
  const routes = new Map((result.edges ?? []).map((e) => [e.id, e as ElkExtendedEdge]));

  const placedEdges = edges.map(({ edge, index }, i): BaseLayout<N>['edges'][number] => {
    const label = shapes.get(`l${i}`)!;
    const lane = { x: label.x! + label.width! / 2, top: label.y!, bottom: label.y! + label.height! };
    const first = sectionPoints(routes.get(`l${i}a`));
    const last = sectionPoints(routes.get(`l${i}z`));
    const points = backEdges.has(edge) ? [...first.reverse(), ...last.reverse()] : [...first, ...last];
    return { index, labelHeight: edge.labelHeight, points, lane, isOpen: !routes.has(`l${i}z`) };
  });
  const placedNodes = nodes.map((node) => {
    const shape = shapes.get(nodeKey(node.id));
    if (!shape) return { node, x: 0, y: 0, width: 0, height: 0 };
    return { node, x: shape.x! + shape.width! / 2, y: shape.y! + shape.height! / 2, width: shape.width!, height: shape.height! };
  });
  const placedBoxes = new Map([...boxes.keys()].map((id) => [id, { x: shapes.get(`c${id}`)!.x!, y: shapes.get(`c${id}`)!.y! }]));

  return { nodes: placedNodes, edges: placedEdges, width: result.width!, height: result.height!, boxes: placedBoxes };
}

export async function layoutGraph<N extends LayoutNode, E extends LayoutEdge>(nodes: N[], edges: E[], rootId: number): Promise<BaseLayout<N>> {
  const outgoing = new Map<number, E[]>();
  for (const e of edges) outgoing.set(e.from, [...(outgoing.get(e.from) ?? []), e]);
  const { backEdges, reachable } = findBackEdges(outgoing, rootId);
  const shownNodes = nodes.filter((n) => reachable.has(n.id));
  const nodeById = new Map(shownNodes.map((n) => [n.id, n]));
  const shownEdges = edges.map((edge, index) => ({ edge, index })).filter(({ edge: e }) => reachable.has(e.from) && nodeById.has(e.to));
  const isStub = (id: number) => nodeById.get(id)!.isStub;

  // 戦型の列を先に並べて大きさを決め、開始からの序盤の図では列を 1 つの箱として扱う
  const columns = findColumns(
    shownNodes,
    shownEdges.map(({ edge }) => edge),
    rootId,
  );
  const columnOf = new Map([...columns].flatMap(([head, region]) => [...region].map((id) => [id, head] as const)));
  const columnLayouts = await Promise.all(
    [...columns].map(([head, region]) =>
      runElk(
        shownNodes.filter((n) => region.has(n.id)),
        shownEdges.filter(({ edge }) => region.has(edge.from)),
        head,
        backEdges,
        isStub,
        new Map(),
        COLUMN_PADDING,
      ).then((layout) => [head, layout] as const),
    ),
  );
  const boxes = new Map(
    columnLayouts.map(([head, layout]) => [head, { width: layout.width, height: layout.height, portX: layout.nodes.find((p) => p.node.id === head)!.x }]),
  );
  const top = await runElk(
    shownNodes.filter((n) => !columnOf.has(n.id)),
    shownEdges.filter(({ edge }) => !columnOf.has(edge.from)),
    rootId,
    backEdges,
    isStub,
    boxes,
  );

  const placedNodes = [...top.nodes];
  const placedEdges = [...top.edges];
  for (const [head, layout] of columnLayouts) {
    const { y: dy } = top.boxes.get(head)!;
    const dx = top.boxes.get(head)!.x + alignColumnEntry(placedEdges, shownEdges, head);
    placedNodes.push(...layout.nodes.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })));
    placedEdges.push(
      ...layout.edges.map((p) => ({
        ...p,
        points: p.points.map(([x, y]): Point => [x + dx, y + dy]),
        lane: { x: p.lane.x + dx, top: p.lane.top + dy, bottom: p.lane.bottom + dy },
      })),
    );
  }
  return { nodes: placedNodes, edges: placedEdges, width: top.width, height: top.height };
}

const ENTRY_JOG_LIMIT = 20;

// 列の箱へ入る線は、合流した横線から大ノードの中心へ数 px ずれて入ることがある。
// 上から降りてくる線に大ノードの中心がそろうよう列を動かし、点が線の折れ目に乗らないようにする。動かした量を返す
function alignColumnEntry<E extends LayoutEdge>(edges: BaseLayout<LayoutNode>['edges'], shownEdges: IndexedEdge<E>[], head: number): number {
  const entering = edges.filter((p) => !p.isOpen && shownEdges.find((e) => e.index === p.index)?.edge.to === head && p.points.length >= 4);
  if (entering.length === 0) return 0;
  const [portX, barY] = entering[0].points.at(-2)!;
  if (entering.some((p) => p.points.at(-2)![0] !== portX || p.points.at(-2)![1] !== barY || p.points.at(-3)![1] !== barY)) return 0;
  const offsets = new Set(
    entering.flatMap((p) => {
      const [[x0], [x1]] = p.points.slice(-4, -2);
      return x0 === x1 && x1 !== portX && Math.abs(x1 - portX) < ENTRY_JOG_LIMIT ? [x1 - portX] : [];
    }),
  );
  if (offsets.size !== 1) return 0;
  const [shift] = offsets;
  for (const p of entering) {
    const [, end] = p.points.splice(-2, 2);
    p.points.push([portX + shift, barY], [end[0] + shift, end[1]]);
  }
  return shift;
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

  const routes = base.edges.map((p) => {
    const lane = { x: p.lane.x, top: p.lane.top + shift(p.lane.top), bottom: p.lane.bottom + shift(p.lane.bottom) + (growth.get(p.index) ?? 0) };
    const points = p.points.map(([x, y]): Point => [x, y + shift(y)]);
    if (p.isOpen) points.push([lane.x, lane.bottom]);
    return { edge: edges[p.index], lane, points };
  });
  const stubLane = new Map(routes.filter((_, i) => base.edges[i].isOpen).map((p) => [p.edge.to, p.lane]));
  const placedNodes = base.nodes.map(({ node, x, y, width, height }): PlacedNode<N> => {
    const lane = node.isStub ? stubLane.get(node.id) : undefined;
    return lane ? { node, x: lane.x, y: lane.bottom, width: 0, height: 0 } : { node, x, y: y + shift(y), width, height };
  });
  const junctions = findJunctions(routes, placedNodes);
  const placedEdges = routes.map(({ edge, lane, points }, i): PlacedEdge<E> => ({ edge, path: roundedPath(points), lane, junctions: junctions[i] }));

  return {
    nodes: placedNodes,
    edges: placedEdges,
    width: base.width,
    height: base.height + shifts.reduce((sum, [, extra]) => sum + extra, 0),
  };
}

function isOnPolyline([x, y]: Point, points: Point[]): boolean {
  return points.some(([x1, y1], i) => {
    const next = points[i + 1];
    if (!next) return false;
    const [x2, y2] = next;
    return Math.abs((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) < 0.5 && x >= Math.min(x1, x2) - 0.5 && x <= Math.max(x1, x2) + 0.5 && y >= Math.min(y1, y2) - 0.5 && y <= Math.max(y1, y2) + 0.5;
  });
}

// lines はどれも同じ点から始まる。1 本目を辿り、すべての線が重なっている最後の点と、そこへ向かう向きを返す
function lastSharedPoint(lines: Point[][]): { point: Point; direction: Point } | undefined {
  const [first, ...others] = lines;
  let shared: { point: Point; direction: Point } | undefined;
  for (let i = 0; i + 1 < first.length; i++) {
    const [x1, y1] = first[i];
    const [x2, y2] = first[i + 1];
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length === 0) continue;
    const direction: Point = [(x2 - x1) / length, (y2 - y1) / length];
    // 1px ずつ進め、角そのものも必ず調べる。辺の始点は前の辺の終点として調べ済みなので、向きは角へ入る向きのままにする
    for (const d of [...Array(Math.ceil(length)).keys(), length]) {
      if (d === 0 && i > 0) continue;
      const point: Point = [x1 + direction[0] * d, y1 + direction[1] * d];
      if (!others.every((line) => isOnPolyline(point, line))) return shared;
      shared = { point, direction };
    }
  }
  return shared;
}

// 線は角を丸めて描くので、角で分かれる線は角の手前で曲がり始める。点は曲線が分かれ始める所に置く
function curveSplitPoint(lines: Point[][], { point, direction }: { point: Point; direction: Point }): Point {
  const back = Math.max(
    0,
    ...lines.map((line) => {
      const corners = distinctPoints(line);
      const i = corners.findIndex(([x, y], j) => j > 0 && j < corners.length - 1 && Math.hypot(x - point[0], y - point[1]) < 1);
      return i < 0 ? 0 : cornerRadius(corners, i);
    }),
  );
  return [point[0] - direction[0] * back, point[1] - direction[1] * back];
}

function junctionOf(lines: Point[][]): Point | undefined {
  const shared = lastSharedPoint(lines);
  return shared && curveSplitPoint(lines, shared);
}

// 同じノードへ合流する線は、すべてが 1 本になる点で、同じノードから分かれる線は、1 本だった線が初めて分かれる点で示す。
// 分岐・合流のための見えないノードは、合流と分岐をまとめて 1 点で示す
function findJunctions<N extends LayoutNode, E extends LayoutEdge>(routes: { edge: E; points: Point[] }[], nodes: PlacedNode<N>[]): Point[][] {
  const junctions: Point[][] = routes.map(() => []);
  const add = (index: number, point: Point | undefined) => {
    if (point) junctions[index].push(point);
  };
  const indexesOf = (key: 'from' | 'to', id: number) => routes.flatMap((r, i) => (r.edge[key] === id && r.points.length > 1 ? [i] : []));
  for (const { node, x, y, width } of nodes) {
    if (node.isStub) continue;
    const incoming = indexesOf('to', node.id);
    const outgoing = indexesOf('from', node.id);
    const merged = incoming.length > 1 ? junctionOf(incoming.map((i) => [...routes[i].points].reverse())) : undefined;
    const split = outgoing.length > 1 ? junctionOf(outgoing.map((i) => routes[i].points)) : undefined;
    if (width === 0) {
      // 合流と分岐が同じノードなら、線が実際に分かれる所の 1 点にする
      if (split) add(outgoing[0], split);
      else if (merged) add(incoming[0], merged);
      else if (incoming.length + outgoing.length > 2) add(incoming[0] ?? outgoing[0], [x, y]);
      continue;
    }
    if (merged) add(incoming[0], merged);
    if (split) add(outgoing[0], split);
  }
  return junctions;
}
