import type { PlaybookBoardTransitionDto, PlaybookNodeDto } from '@/lib/api/types';
import type { DraftNode, DraftShape } from '../hooks/useResearchDraft';
import type { PlaybookTree, TreeBoard, TreeMove } from './playbookTree';

// 手元の ID は保存済みの ID と重ならず、行き止まりの仮ノード（負の ID）とも重ならない値にする
const DRAFT_ID_BASE = 2 ** 40;
const DRAFT_BOARD_PREFIX = 'draft:';

export const isDraftNodeId = (id: number) => id >= DRAFT_ID_BASE;
export const isDraftBoard = (tree: PlaybookTree, sfen: string) => tree.boards.get(sfen)?.id.startsWith(DRAFT_BOARD_PREFIX) ?? false;

// 保存していない手と名前を、保存済みの定跡に重ねた表示用の木。分岐する局面は保存のときにノードになるので、ここでもノードにする
export function withDraft(tree: PlaybookTree, draftNodes: DraftNode[], draftShapes: Map<string, DraftShape>): PlaybookTree {
  if (draftNodes.length === 0) return tree;

  let nextId = DRAFT_ID_BASE;
  const children = new Map([...tree.children].map(([sfen, moves]) => [sfen, [...moves]]));
  const parents = new Map(tree.parents);
  const boards = new Map([...tree.boards].map(([sfen, b]) => [sfen, { ...b }]));
  const nodes = new Map(tree.nodes);
  const transitions = [...tree.transitions];

  for (const n of draftNodes) {
    boards.set(n.sfen, { id: `${DRAFT_BOARD_PREFIX}${n.sfen}`, sfen: n.sfen });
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

  const makeNode = (board: TreeBoard, name: string, memo: string) => {
    const node: PlaybookNodeDto = { id: nextId++, name, memo };
    nodes.set(node.id, node);
    board.nodeId = node.id;
  };
  for (const [sfen, shape] of draftShapes) {
    const board = boards.get(sfen);
    if (board && board.nodeId === undefined) makeNode(board, shape.name, shape.memo);
  }
  for (const board of boards.values()) {
    if (board.nodeId === undefined && (children.get(board.sfen)?.length ?? 0) > 1) makeNode(board, '', '');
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
