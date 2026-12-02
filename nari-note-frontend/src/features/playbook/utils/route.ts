import type { PlaybookTree, TreeMove } from './playbookTree';

// 盤でたどった 1 手。まとめた別の局面の手で進んだときは、from からその手は指せない
export interface RouteStep {
  from: string;
  usi: string;
  to: string;
}

// route を開始局面から sfen までで切ったもの。sfen を通らなければ null
export function routeTo(route: RouteStep[], sfen: string): RouteStep[] | null {
  if (route[0]?.from === sfen) return [];
  const index = route.findIndex((s) => s.to === sfen);
  return index < 0 ? null : route.slice(0, index + 1);
}

// 次に進める手。続きが無ければ、同じノードにまとめた局面の続きを使う
export function movesFrom(tree: PlaybookTree, sfen: string): TreeMove[] {
  const own = tree.children.get(sfen) ?? [];
  const nodeId = tree.boards.get(sfen)?.nodeId;
  if (own.length > 0 || nodeId === undefined) return own;
  for (const board of tree.boards.values()) {
    const moves = board.nodeId === nodeId ? tree.children.get(board.sfen) : undefined;
    if (moves && moves.length > 0) return moves;
  }
  return [];
}
