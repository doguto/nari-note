import type { PieceData as Piece, PieceOwner, PieceType } from '@/lib/kif-player';
import { parseSfen } from './sfen';

export type DiffMark = 'added' | 'removed';

export interface DiffCell {
  piece: Piece | null;
  mark?: DiffMark;
}

export interface DiffHand {
  type: PieceType;
  count: number;
  mark?: DiffMark;
}

export interface BoardDiff {
  cells: DiffCell[][];
  hands: Record<PieceOwner, DiffHand[]>;
}

const HAND_ORDER: PieceType[] = ['飛', '角', '金', '銀', '桂', '香', '歩'];

const samePiece = (a: Piece | null, b: Piece | null) => a?.type === b?.type && a?.owner === b?.owner;

// other の局面を base と比べる。other で無くなった駒は、消えた駒として base の駒を残す
export function diffBoards(baseSfen: string, otherSfen: string): BoardDiff {
  const base = parseSfen(baseSfen);
  const other = parseSfen(otherSfen);

  const cells = other.board.map((row, r) =>
    row.map((piece, c): DiffCell => {
      const before = base.board[r][c];
      if (samePiece(before, piece)) return { piece };
      if (piece) return { piece, mark: 'added' };
      return { piece: before, mark: 'removed' };
    }),
  );

  const handsOf = (owner: PieceOwner): DiffHand[] => {
    const countOf = (list: { type: PieceType; count: number }[], type: PieceType) => list.find((h) => h.type === type)?.count ?? 0;
    return HAND_ORDER.flatMap((type) => {
      const before = countOf(base.captured[owner], type);
      const after = countOf(other.captured[owner], type);
      const kept = Math.min(before, after);
      const hands: DiffHand[] = kept > 0 ? [{ type, count: kept }] : [];
      if (after > before) hands.push({ type, count: after - before, mark: 'added' });
      if (after < before) hands.push({ type, count: before - after, mark: 'removed' });
      return hands;
    });
  };

  return { cells, hands: { sente: handsOf('sente'), gote: handsOf('gote') } };
}
