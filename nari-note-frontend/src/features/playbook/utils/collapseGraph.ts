import { type PlaybookTree, type TreeBoard, type TreeMove, nodeIdOf } from './playbookTree';
import { destinationOf, flipSfen, flipUsi, moveLabel } from './shogiRules';

export interface ChainMove {
  usi: string;
  label: string;
  sfen: string;
}

export interface ChainStart {
  sfen: string;
  transitionId: number;
}

export interface Chain {
  // 札の手を指した遷移。まとめた局面の同じ手は 1 つの札になるので、複数ありうる
  starts: ChainStart[];
  from: number;
  to: number;
  // 札として描く手。開始局面と点を描かないノードから出る辺には無い
  first?: ChainMove;
  // 辺に畳んだ局面に着く手。行き先のノードに着く手は含まない
  moves: ChainMove[];
  // 行き先に着く局面。まとめた手順の数だけある
  lastSfens: string[];
  isOmitted: boolean;
  condition: string;
  isConditional: boolean;
  // 線に畳んだ局面を表示しているとき、その局面と次の手を線の上に札で描く
  focus?: ChainFocus;
}

export interface ChainFocus {
  // 表示中の局面に来た手。辺の札がその手なら無い
  move?: ChainMove;
  // 次の局面が点を描くノードなら、札を描かずにそのままつなぐ
  next?: ChainMove;
  isOmittedBefore: boolean;
  isOmittedAfter: boolean;
}

export interface CollapsedNode {
  id: number;
  label: string;
  positionCount: number;
  sfen: string;
  isStub: boolean;
  // 名前もメモも無いノードは、分岐・合流のためのもので本質ではないので点を描かない
  isJunction: boolean;
  // 札の先で行き先が分かれるところ。線の分かれ目としてだけ使う
  isFork: boolean;
}

export interface CollapsedGraph {
  nodes: CollapsedNode[];
  chains: Chain[];
  rootId: number;
}

const ROOT_LABEL = '開始';
const UNNAMED_LABEL = '名前なし';
// 保存済みの ID・手元の ID と重ならない値にする
const FORK_ID_BASE = 2 ** 41;

export const isStubId = (id: number) => id < 0;

interface Edge {
  from: number;
  moves: ChainMove[];
  transitionId: number;
  condition: string;
  endNodeId?: number;
}

// 同じ行き先に着く手順をまとめたもの。行き止まりは 1 つにまとめる
interface Line {
  edges: Edge[];
  end?: number;
}

// ノードから出る遷移を、次のノードか行き止まりまで辿って 1 本の辺にする。ノードでない局面は出る遷移が 1 本以下
function edgesOf(tree: PlaybookTree): Edge[] {
  const edges: Edge[] = [];
  for (const board of tree.boards.values()) {
    if (board.nodeId === undefined) continue;
    for (const first of tree.children.get(board.sfen) ?? []) {
      const moves: TreeMove[] = [first];
      let cursor = first.child;
      const visited = new Set([board.sfen]);
      while (nodeIdOf(tree, cursor) === undefined && !visited.has(cursor)) {
        visited.add(cursor);
        const next = tree.children.get(cursor)?.[0];
        if (!next) break;
        moves.push(next);
        cursor = next.child;
      }
      edges.push({
        from: board.nodeId,
        moves: labelMoves(board.sfen, moves, board.isFlipped),
        transitionId: first.transition.id,
        condition: first.transition.condition,
        endNodeId: nodeIdOf(tree, cursor),
      });
    }
  }
  return edges;
}

// 出発の局面がノードに反転して加わっていれば、手もノードの向きに反転して扱う
function labelMoves(fromSfen: string, moves: TreeMove[], isFlipped: boolean): ChainMove[] {
  let sfen = fromSfen;
  let previousTo: number | undefined;
  return moves.map((m) => {
    const usi = isFlipped ? flipUsi(m.usi) : m.usi;
    const label = moveLabel(isFlipped ? flipSfen(sfen) : sfen, usi, previousTo);
    previousTo = destinationOf(usi);
    sfen = m.child;
    return { usi, label, sfen: m.child };
  });
}

// 残すノードか行き止まりに着くまで、畳むノードを通り抜けて辿る
function linesFrom(starts: Edge[], outgoing: Map<number, Edge[]>, isKept: (nodeId: number) => boolean): Line[] {
  const reached = new Set(starts);
  const incoming = new Map<number, Edge[]>();
  const lasts = new Map<number | undefined, Edge[]>();
  for (const e of reached) {
    if (e.endNodeId === undefined || isKept(e.endNodeId)) {
      lasts.set(e.endNodeId, [...(lasts.get(e.endNodeId) ?? []), e]);
      continue;
    }
    incoming.set(e.endNodeId, [...(incoming.get(e.endNodeId) ?? []), e]);
    for (const next of outgoing.get(e.endNodeId) ?? []) reached.add(next);
  }
  // 行き先の無い循環は行き止まりとして扱う
  if (lasts.size === 0) return [{ edges: [...reached] }];
  return [...lasts].map(([end, edges]) => {
    const members = new Set(edges);
    for (const e of members) for (const previous of incoming.get(e.from) ?? []) members.add(previous);
    return { edges: [...members], end };
  });
}

// 名前かメモのあるノード・まとめたノード・開始局面を点として描き、その間を線で結ぶ。
// 点を描かないノードは線に畳み、同じ行き先に着く線は 1 本にする。keepsAll では点を描かないノードも畳まずに残す。
// focusNodeId のノードが開始局面か点を描かない分岐点なら、出る手を札で描く
export function collapseGraph(tree: PlaybookTree, keepsAll = false, focusNodeId?: number): CollapsedGraph {
  const rootId = nodeIdOf(tree, tree.rootSfen)!;
  const boardsByNode = new Map<number, TreeBoard[]>();
  for (const b of tree.boards.values()) {
    if (b.nodeId !== undefined) boardsByNode.set(b.nodeId, [...(boardsByNode.get(b.nodeId) ?? []), b]);
  }
  const boardsOf = (nodeId: number) => boardsByNode.get(nodeId) ?? [];

  const edges = edgesOf(tree);
  const outgoing = new Map<number, Edge[]>();
  for (const e of edges) outgoing.set(e.from, [...(outgoing.get(e.from) ?? []), e]);

  const allNodes = [...tree.nodes.values()].map((n): CollapsedNode => {
    const boards = boardsOf(n.id);
    const isJunction = n.id !== rootId && !n.name && !n.memo && boards.length === 1;
    return {
      id: n.id,
      label: isJunction ? '' : n.name || (n.id === rootId ? ROOT_LABEL : UNNAMED_LABEL),
      positionCount: boards.length,
      sfen: n.id === rootId ? tree.rootSfen : boards[0].sfen,
      isStub: false,
      isJunction,
      isFork: false,
    };
  });
  // 条件を書いた辺の出るノードは、条件を描くために残す
  const nodes = allNodes.filter((n) => keepsAll || !n.isJunction || (outgoing.get(n.id) ?? []).some((e) => e.condition));
  const keptIds = new Set(nodes.map((n) => n.id));
  const isKept = (nodeId: number) => keptIds.has(nodeId);
  const conditional = conditionalTransitions(
    edges.filter((e) => isKept(e.from)),
    outgoing,
    isKept,
  );

  let extraCount = 0;
  const addNode = (kind: 'isStub' | 'isFork', sfen: string) => {
    extraCount += 1;
    const id = kind === 'isStub' ? -extraCount : FORK_ID_BASE + extraCount;
    nodes.push({ id, label: '', positionCount: 1, sfen, isStub: false, isJunction: false, isFork: false, [kind]: true });
    return id;
  };
  const startOf = (e: Edge): ChainStart => ({ sfen: e.moves[0].sfen, transitionId: e.transitionId });
  const chainOf = (starts: Edge[], from: number, line: Line, first?: ChainMove): Chain => {
    const [start] = starts;
    const lastSfens = line.edges.filter((e) => e.endNodeId === line.end).map((e) => e.moves[e.moves.length - 1].sfen);
    const moves = new Map(line.edges.flatMap((e) => e.moves).map((m) => [m.sfen, m]));
    if (line.end !== undefined) lastSfens.forEach((s) => moves.delete(s));
    return {
      starts: starts.map(startOf),
      from,
      to: line.end ?? addNode('isStub', start.moves[0].sfen),
      first,
      moves: [...moves.values()],
      lastSfens,
      isOmitted: line.edges.length > 1 || line.edges[0].moves.length > 1,
      condition: start.condition,
      isConditional: conditional.has(start.transitionId),
    };
  };

  const chains: Chain[] = [];
  for (const node of [...nodes]) {
    const out = outgoing.get(node.id) ?? [];
    const isPoint = node.isJunction || node.id === rootId;
    const isFocusedPoint = isPoint && !keepsAll && node.id === focusNodeId;
    if (isPoint && !isFocusedPoint) {
      const isSeparate = (e: Edge) => e.condition !== '' || conditional.has(e.transitionId);
      const plain = out.filter((e) => !isSeparate(e));
      const groups = [...(plain.length > 0 ? [plain] : []), ...out.filter(isSeparate).map((e) => [e])];
      for (const group of groups) {
        for (const line of linesFrom(group, outgoing, isKept)) chains.push(chainOf(group, node.id, line));
      }
      continue;
    }
    for (const starts of sameMoveGroups(out)) {
      const first = starts[0].moves[0];
      const lines = linesFrom(starts, outgoing, isKept);
      // 表示中だけ札を描くので、分岐点を足してグラフの形を変えない
      if (lines.length === 1 || isFocusedPoint) {
        for (const line of lines) chains.push(chainOf(starts, node.id, line, first));
        continue;
      }
      const isShared = starts.length > 1;
      const isDirect = (e: Edge) => e.endNodeId === undefined || isKept(e.endNodeId);
      const through = starts.filter((e) => !isDirect(e));
      const shared = starts.map((e) => (isDirect(e) ? [e.moves[0]] : e.moves));
      const sharedSfens = new Set(shared.flatMap((moves) => moves.map((m) => m.sfen)));
      const fork = addNode('isFork', first.sfen);
      chains.push({
        starts: starts.map(startOf),
        from: node.id,
        to: fork,
        first,
        moves: shared.flat(),
        lastSfens: shared.map((moves) => moves[moves.length - 1].sfen),
        isOmitted: shared.some((moves) => moves.length > 1),
        condition: starts[0].condition,
        isConditional: !isShared && conditional.has(starts[0].transitionId),
      });
      for (const line of lines) {
        const chain = chainOf(starts, fork, { ...line, edges: line.edges.filter((e) => !through.includes(e)) });
        chains.push({
          ...chain,
          moves: chain.moves.filter((m) => !sharedSfens.has(m.sfen)),
          condition: '',
          isConditional: isShared && starts.some((e) => conditional.has(e.transitionId)),
        });
      }
    }
  }

  return { nodes, chains, rootId };
}

// 線に畳んだ局面を表示しているとき、その局面を通る辺に focus を付ける
export function focusChains(tree: PlaybookTree, graph: CollapsedGraph, focusSfen: string): Chain[] {
  const keptIds = new Set(graph.nodes.map((n) => n.id));
  const isKept = (nodeId: number) => keptIds.has(nodeId);
  const focusNodeId = nodeIdOf(tree, focusSfen);
  if (focusNodeId !== undefined && isKept(focusNodeId)) return graph.chains;
  const chain = graph.chains.find((c) => c.moves.some((m) => m.sfen === focusSfen));
  if (!chain) return graph.chains;
  const focus = focusOn(tree, chain, focusSfen, isKept);
  return graph.chains.map((c) => (c === chain ? { ...c, focus } : c));
}

function focusOn(tree: PlaybookTree, chain: Chain, focusSfen: string, isKept: (nodeId: number) => boolean): ChainFocus {
  const onChain = (sfen: string) => chain.moves.find((m) => m.sfen === sfen);
  const isDrawn = (sfen: string) => {
    const nodeId = nodeIdOf(tree, sfen);
    return nodeId !== undefined && isKept(nodeId);
  };
  const isChip = (sfen: string) => chain.first !== undefined && chain.starts.some((s) => s.sfen === sfen);
  const before: string[] = [];
  for (let parent = tree.parents.get(focusSfen); parent && !isDrawn(parent.sfen); parent = tree.parents.get(parent.sfen)) {
    before.push(parent.sfen);
  }
  const move = isChip(focusSfen) ? undefined : onChain(focusSfen);
  const isOmittedBefore = before.some((s) => !!onChain(s) && !isChip(s));

  const children = tree.children.get(focusSfen) ?? [];
  // 畳んだ合流点・分岐点の先は 1 つに決まらないので、省略だけ描く
  if (nodeIdOf(tree, focusSfen) !== undefined || children.length !== 1) {
    return { move, isOmittedBefore, isOmittedAfter: children.length > 0 };
  }
  const next = isDrawn(children[0].child) ? undefined : onChain(children[0].child);
  return {
    move,
    next,
    isOmittedBefore,
    isOmittedAfter: !!next && ((tree.children.get(next.sfen)?.length ?? 0) > 0 || isStubId(chain.to)),
  };
}

// 条件を書いた辺は、条件を描くために分けておく
function sameMoveGroups(edges: Edge[]): Edge[][] {
  const groups = new Map<string, Edge[]>();
  for (const e of edges) {
    const key = e.condition ? `condition:${e.transitionId}` : e.moves[0].label;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return [...groups.values()];
}

// まとめた局面から同じ手を指して行き先が分かれるのは、局面の違いで手の意味が変わるところ
function conditionalTransitions(edges: Edge[], outgoing: Map<number, Edge[]>, isKept: (nodeId: number) => boolean): Set<number> {
  const groups = new Map<string, Edge[]>();
  for (const e of edges) {
    const key = `${e.from}:${e.moves[0].label}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const result = new Set<number>();
  for (const group of groups.values()) {
    if (group.length === 1) continue;
    const destinations = new Set(
      group.map((e) =>
        linesFrom([e], outgoing, isKept)
          .map((l) => (l.end !== undefined ? `node:${l.end}` : 'open'))
          .sort()
          .join(),
      ),
    );
    if (destinations.size > 1) group.forEach((e) => result.add(e.transitionId));
  }
  return result;
}
