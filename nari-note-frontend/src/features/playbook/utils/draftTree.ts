import type { PlaybookBoardTransitionDto, PlaybookNodeDto, PlaybookNodeSize } from '@/lib/api/types';
import { DEFAULT_NODE_SIZE } from './nodeSize';
import type { PlaybookTree, TreeBoard, TreeMove } from './playbookTree';

export interface DraftNode {
  sfen: string;
  parentSfen: string;
  usi: string;
  label: string;
}

// 保存していない局面に付けた名前・メモ・サイズ。あればその局面はノードになる
export interface DraftShape {
  name: string;
  memo: string;
  size: PlaybookNodeSize;
}

// sfen の局面を、targetSfen の局面が属するノードに加える。isFlipped なら、sfen の局面を反転すると targetSfen の局面に似ている
export interface DraftJoin {
  sfen: string;
  targetSfen: string;
  isFlipped: boolean;
}

export interface DraftLine {
  // 手元の手順がつながる、保存済みの局面
  anchorSfen: string;
  nodes: DraftNode[];
}

// 手元の ID は保存済みの ID と重ならず、行き止まりの仮ノード（負の ID）とも重ならない値にする
const DRAFT_ID_BASE = 2 ** 40;
const DRAFT_BOARD_PREFIX = 'draft:';

export const isDraftNodeId = (id: number) => id >= DRAFT_ID_BASE;
export const isDraftBoard = (tree: PlaybookTree, sfen: string) => tree.boards.get(sfen)?.id.startsWith(DRAFT_BOARD_PREFIX) ?? false;

// 保存していない手・名前・ノードへの追加を、保存済みの定跡に重ねた表示用の木。保存のときと同じ順に当てはめる
export function withDraft(
  tree: PlaybookTree,
  draftNodes: DraftNode[],
  draftShapes: Map<string, DraftShape>,
  draftJoins: DraftJoin[],
): PlaybookTree {
  if (draftNodes.length === 0 && draftJoins.length === 0) return tree;

  let nextId = DRAFT_ID_BASE;
  const children = new Map([...tree.children].map(([sfen, moves]) => [sfen, [...moves]]));
  const parents = new Map(tree.parents);
  const boards = new Map([...tree.boards].map(([sfen, b]) => [sfen, { ...b }]));
  const nodes = new Map(tree.nodes);
  const transitions = [...tree.transitions];

  for (const n of draftNodes) {
    boards.set(n.sfen, { id: `${DRAFT_BOARD_PREFIX}${n.sfen}`, sfen: n.sfen, isFlipped: false });
  }
  for (const n of draftNodes) {
    const from = boards.get(n.parentSfen);
    if (!from) continue;
    const transition: PlaybookBoardTransitionDto = {
      id: nextId++,
      fromBoardId: from.id,
      toBoardId: `${DRAFT_BOARD_PREFIX}${n.sfen}`,
      usi: n.usi,
      condition: '',
    };
    const move: TreeMove = { usi: n.usi, child: n.sfen, transition };
    children.set(n.parentSfen, [...(children.get(n.parentSfen) ?? []), move]);
    parents.set(n.sfen, { sfen: n.parentSfen, usi: n.usi });
    transitions.push(transition);
  }

  const makeNode = (board: TreeBoard, name = '', memo = '', size: PlaybookNodeSize = DEFAULT_NODE_SIZE) => {
    const node: PlaybookNodeDto = { id: nextId++, name, memo, size };
    nodes.set(node.id, node);
    board.nodeId = node.id;
    return node;
  };
  for (const [sfen, shape] of draftShapes) {
    const board = boards.get(sfen);
    if (board && board.nodeId === undefined) makeNode(board, shape.name, shape.memo, shape.size);
  }
  for (const board of boards.values()) {
    if (board.nodeId === undefined && (children.get(board.sfen)?.length ?? 0) > 1) makeNode(board);
  }
  const nodeOf = (board: TreeBoard) => (board.nodeId !== undefined ? nodes.get(board.nodeId) : undefined) ?? makeNode(board);
  for (const join of draftJoins) {
    const target = boards.get(join.targetSfen);
    const board = boards.get(join.sfen);
    if (!target || !board) continue;
    const keep = nodeOf(target);
    const drop = nodeOf(board);
    if (keep.id === drop.id) continue;
    // 保存のときと同じく、まとめる先の向きを保ち、加わる側の局面だけ向きを付け直す
    const toggle = board.isFlipped !== target.isFlipped !== join.isFlipped;
    for (const b of boards.values()) if (b.nodeId === drop.id && toggle) b.isFlipped = !b.isFlipped;
    const memo = [keep.memo, drop.memo].filter((m) => m.length > 0).join('\n');
    const size = keep.size === DEFAULT_NODE_SIZE ? drop.size : keep.size;
    nodes.set(keep.id, { ...keep, name: keep.name || drop.name, memo, size });
    nodes.delete(drop.id);
    for (const b of boards.values()) if (b.nodeId === drop.id) b.nodeId = keep.id;
  }

  return {
    ...tree,
    children,
    parents,
    boards,
    boardsById: new Map([...boards.values()].map((b) => [b.id, b])),
    nodes,
    transitions,
  };
}
