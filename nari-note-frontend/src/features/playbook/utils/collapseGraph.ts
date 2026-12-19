import type { PlaybookNodeSize } from '@/lib/api/types';
import { DEFAULT_NODE_SIZE } from './nodeSize';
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
  // 札として描く手
  first?: ChainMove;
  // 辺に畳んだ局面に着く手。行き先のノードに着く手は含まない
  moves: ChainMove[];
  // 行き先に着く手。まとめた手順の数だけある
  lastMoves: ChainMove[];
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
  size: PlaybookNodeSize;
  sfen: string;
  isStub: boolean;
  // 名前もメモも無く小さいノードは、分岐・合流のためのもので本質ではないので点を描かない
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

// 名前かメモのあるノード・まとめたノード・開始局面を点として描き、その間を線で結ぶ。点から出る手は札で描き、同じ手は 1 つにまとめる。
// 点を描かないノードは線に畳み、同じ行き先に着く線は 1 本にする。keepsAll では点を描かないノードも畳まずに残す。
export function collapseGraph(tree: PlaybookTree, keepsAll = false): CollapsedGraph {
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
    const isJunction = n.id !== rootId && !n.name && !n.memo && n.size === DEFAULT_NODE_SIZE && boards.length === 1;
    return {
      id: n.id,
      label: isJunction ? '' : n.name || (n.id === rootId ? ROOT_LABEL : UNNAMED_LABEL),
      positionCount: boards.length,
      size: n.size,
      sfen: n.id === rootId ? tree.rootSfen : boards[0].sfen,
      isStub: false,
      isJunction,
      isFork: false,
    };
  });
  // 条件を書いた辺の出るノードは、条件を描くために残す
  const baseIds = new Set(
    allNodes.filter((n) => keepsAll || !n.isJunction || (outgoing.get(n.id) ?? []).some((e) => e.condition)).map((n) => n.id),
  );
  // 行き先の分かれる分岐点も残し、分かれる前の局面がどちらかの線に乗らないようにする
  const divergent = divergentJunctions(outgoing, (nodeId) => baseIds.has(nodeId));
  const nodes = allNodes.filter((n) => baseIds.has(n.id) || divergent.has(n.id));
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
    nodes.push({ id, label: '', positionCount: 1, size: DEFAULT_NODE_SIZE, sfen, isStub: false, isJunction: false, isFork: false, [kind]: true });
    return id;
  };
  const startOf = (e: Edge): ChainStart => ({ sfen: e.moves[0].sfen, transitionId: e.transitionId });
  const chainOf = (starts: Edge[], from: number, line: Line, first?: ChainMove): Chain => {
    const [start] = starts;
    const lastMoves = line.edges.filter((e) => e.endNodeId === line.end).map((e) => e.moves[e.moves.length - 1]);
    const moves = new Map(line.edges.flatMap((e) => e.moves).map((m) => [m.sfen, m]));
    if (line.end !== undefined) lastMoves.forEach((m) => moves.delete(m.sfen));
    return {
      starts: starts.map(startOf),
      from,
      to: line.end ?? addNode('isStub', start.moves[0].sfen),
      first,
      moves: [...moves.values()],
      lastMoves,
      isOmitted: line.edges.length > 1 || line.edges[0].moves.length > 1,
      condition: start.condition,
      isConditional: conditional.has(start.transitionId),
    };
  };

  const chains: Chain[] = [];
  for (const node of [...nodes]) {
    const out = outgoing.get(node.id) ?? [];
    for (const starts of sameMoveGroups(out)) {
      const first = starts[0].moves[0];
      const lines = linesFrom(starts, outgoing, isKept);
      if (lines.length === 1) {
        chains.push(chainOf(starts, node.id, lines[0], first));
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
        lastMoves: shared.map((moves) => moves[moves.length - 1]),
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

// 線に畳んだ局面か札の局面を表示しているときだけ、その局面を通る辺に focus を付ける。グラフの形と他の辺の札は変えない。
// 表示中の局面が点か辺の札で描かれていれば、その局面の札は足さずに次の手だけ描く。focusSfen が無いのはまとめる先を選んでいるときで、点を描かない分岐点の札は描かない。
// nextSfen は → で進む先。無ければ最初の手で進む
export function focusChains(tree: PlaybookTree, graph: CollapsedGraph, focusSfen?: string, nextSfen?: string): Chain[] {
  const keptIds = new Set(graph.nodes.map((n) => n.id));
  const isKept = (nodeId: number) => keptIds.has(nodeId);
  if (focusSfen === undefined) {
    const junctionIds = new Set(graph.nodes.filter((n) => n.isJunction).map((n) => n.id));
    return graph.chains.map((c) => (junctionIds.has(c.from) ? { ...c, first: undefined } : c));
  }
  const chains = graph.chains;
  const isDrawn = (sfen: string) => {
    const nodeId = nodeIdOf(tree, sfen);
    return nodeId !== undefined && isKept(nodeId);
  };
  const focusNodeId = nodeIdOf(tree, focusSfen);
  if (focusNodeId !== undefined && isKept(focusNodeId)) return focusJunction(tree, graph, focusNodeId, focusSfen, isDrawn);
  const children = tree.children.get(focusSfen) ?? [];
  const child = (children.find((m) => m.child === nextSfen) ?? children[0])?.child;
  const chip = chains.find((c) => isChipOf(c, focusSfen));
  const moveHosts = chip ? [chip] : chains.filter((c) => c.moves.some((m) => m.sfen === focusSfen));
  if (moveHosts.length === 0) return chains;
  const nextHosts = child === undefined ? [] : chains.filter((c) => hasMove(c, child));
  // 線の分かれ目の先では、次の手は分かれた先の線に乗っている
  const host = moveHosts.find((c) => nextHosts.includes(c)) ?? moveHosts[0];
  const nextHost = nextHosts.includes(host) ? host : (nextHosts.find((c) => c.from === host.to) ?? nextHosts[0]);

  const shownIds = new Set(graph.nodes.filter((n) => !n.isJunction && !n.isFork && !n.isStub).map((n) => n.id));
  const focuses = new Map<Chain, ChainFocus>();
  if (!chip) focuses.set(host, arrivalFocus(tree, host, focusSfen, isDrawn));
  if (nextHost && child !== undefined) {
    const next = nextFocus(tree, nextHost, child, (nodeId) => shownIds.has(nodeId));
    if (next) focuses.set(nextHost, { ...(focuses.get(nextHost) ?? { isOmittedBefore: false }), ...next });
  }
  return chains.map((c) => {
    const focus = focuses.get(c);
    return focus ? { ...c, focus } : c;
  });
}

// 点を描かない分岐点は、そこに来た手を線の上に札で描く。来た手が札で描かれていれば足さない
function focusJunction(
  tree: PlaybookTree,
  graph: CollapsedGraph,
  nodeId: number,
  focusSfen: string,
  isDrawn: (sfen: string) => boolean,
): Chain[] {
  const { chains } = graph;
  const isJunction = graph.nodes.some((n) => n.id === nodeId && n.isJunction);
  if (!isJunction || chains.some((c) => isChipOf(c, focusSfen))) return chains;
  const incoming = chains.filter((c) => c.to === nodeId && c.lastMoves.some((m) => m.sfen === focusSfen));
  const parent = tree.parents.get(focusSfen)?.sfen;
  const host = incoming.find((c) => parent !== undefined && (hasMove(c, parent) || isChipOf(c, parent))) ?? incoming[0];
  if (!host) return chains;
  const focus = { ...arrivalFocus(tree, host, focusSfen, isDrawn), move: host.lastMoves.find((m) => m.sfen === focusSfen) };
  return chains.map((c) => (c === host ? { ...c, focus } : c));
}

export const isChipOf = (chain: Chain, sfen: string) => chain.first !== undefined && chain.starts.some((s) => s.sfen === sfen);

const hasMove = (chain: Chain, sfen: string) => [...chain.moves, ...chain.lastMoves].some((m) => m.sfen === sfen);

// 表示中の局面に来た手と、そこまでに省いた手
function arrivalFocus(tree: PlaybookTree, chain: Chain, focusSfen: string, isDrawn: (sfen: string) => boolean): ChainFocus {
  const onChain = (sfen: string) => chain.moves.find((m) => m.sfen === sfen);
  const isChip = (sfen: string) => isChipOf(chain, sfen);
  const before: string[] = [];
  for (let parent = tree.parents.get(focusSfen); parent && !isDrawn(parent.sfen); parent = tree.parents.get(parent.sfen)) {
    before.push(parent.sfen);
  }
  return {
    move: isChip(focusSfen) ? undefined : onChain(focusSfen),
    isOmittedBefore: before.some((s) => !!onChain(s) && !isChip(s)),
    isOmittedAfter: false,
  };
}

// 次の局面が点を描くノードなら、札を描かずにそのままつなぐ
function nextFocus(
  tree: PlaybookTree,
  chain: Chain,
  child: string,
  isShown: (nodeId: number) => boolean,
): Pick<ChainFocus, 'next' | 'isOmittedAfter'> | undefined {
  const nodeId = nodeIdOf(tree, child);
  if (nodeId !== undefined && isShown(nodeId)) return undefined;
  // 線の分かれ目は点が見えないので、そこに着く手も札で描く
  const arrival = isStubId(chain.to) ? undefined : chain.lastMoves.find((m) => m.sfen === child);
  const next = chain.moves.find((m) => m.sfen === child) ?? arrival;
  if (!next) return undefined;
  return {
    next,
    isOmittedAfter: !arrival && ((tree.children.get(next.sfen)?.length ?? 0) > 0 || isStubId(chain.to)),
  };
}

// 畳むノードのうち、出る手ごとに行き先が分かれるもの
function divergentJunctions(outgoing: Map<number, Edge[]>, isKept: (nodeId: number) => boolean): Set<number> {
  const destinations = new Map<number, Set<string>>();
  const destinationsOf = (nodeId: number): Set<string> => {
    const known = destinations.get(nodeId);
    if (known) return known;
    // 循環では、辿り終えたところまでの行き先で扱う
    const result = new Set<string>();
    destinations.set(nodeId, result);
    for (const e of outgoing.get(nodeId) ?? []) {
      if (e.endNodeId === undefined) result.add('open');
      else if (isKept(e.endNodeId)) result.add(`node:${e.endNodeId}`);
      else destinationsOf(e.endNodeId).forEach((d) => result.add(d));
    }
    return result;
  };
  const result = new Set<number>();
  for (const [nodeId, out] of outgoing) {
    if (!isKept(nodeId) && out.length > 1 && destinationsOf(nodeId).size > 1) result.add(nodeId);
  }
  return result;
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
