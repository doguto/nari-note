import type { BoardState, CapturedPiece, CapturedPiecesByOwner, PieceOwner, PieceType } from '@/lib/kif-player';
import { type Kind, type Position, type Side, fromSfen, toSfen } from './shogiRules';

// 研究盤のルール（shogiRules の Position）と、盤の表示（kif-player の BoardState）の間を SFEN で取り持つ

const BASE: Record<Kind, PieceType> = {
  P: '歩', L: '香', N: '桂', S: '銀', G: '金', B: '角', R: '飛', K: '玉',
};
const PROMOTED: Partial<Record<Kind, PieceType>> = {
  P: 'と', L: '成香', N: '成桂', S: '成銀', B: '馬', R: '龍',
};
const KIND_OF: Record<PieceType, { kind: Kind; promoted: boolean }> = {
  '玉': { kind: 'K', promoted: false }, '王': { kind: 'K', promoted: false },
  '飛': { kind: 'R', promoted: false }, '角': { kind: 'B', promoted: false },
  '金': { kind: 'G', promoted: false }, '銀': { kind: 'S', promoted: false },
  '桂': { kind: 'N', promoted: false }, '香': { kind: 'L', promoted: false },
  '歩': { kind: 'P', promoted: false },
  '龍': { kind: 'R', promoted: true }, '馬': { kind: 'B', promoted: true },
  '成銀': { kind: 'S', promoted: true }, '成桂': { kind: 'N', promoted: true },
  '成香': { kind: 'L', promoted: true }, 'と': { kind: 'P', promoted: true },
};
const HAND_ORDER: Kind[] = ['R', 'B', 'G', 'S', 'N', 'L', 'P'];
const RANKS = 'abcdefghi';

const ownerOf = (side: Side): PieceOwner => (side === 'b' ? 'sente' : 'gote');
const sideOf = (owner: PieceOwner): Side => (owner === 'sente' ? 'b' : 'w');
// Board の行列は row 0 = 一段目、col 0 = 9 筋。Position のマスは (筋 - 1) * 9 + 段
const squareOf = (row: number, col: number) => (8 - col) * 9 + row;

export interface ParsedSfen {
  board: BoardState;
  captured: CapturedPiecesByOwner;
  turn: PieceOwner;
}

export function parseSfen(sfen: string): ParsedSfen {
  const position = fromSfen(sfen);
  const board: BoardState = Array.from({ length: 9 }, (_, row) =>
    Array.from({ length: 9 }, (_, col) => {
      const piece = position.board[squareOf(row, col)];
      if (!piece) return null;
      const owner = ownerOf(piece.side);
      const type = piece.promoted ? PROMOTED[piece.kind]! : piece.kind === 'K' && owner === 'gote' ? '王' : BASE[piece.kind];
      return { type, owner };
    }),
  );
  const toCaptured = (side: Side): CapturedPiece[] =>
    HAND_ORDER.filter((kind) => position.hands[side][kind] > 0).map((kind) => ({ type: BASE[kind], count: position.hands[side][kind] }));

  return {
    board,
    captured: { sente: toCaptured('b'), gote: toCaptured('w') },
    turn: ownerOf(position.turn),
  };
}

// 盤面エディタで作った局面を、手番を付けて SFEN にする
export function boardToSfen(board: BoardState, captured: CapturedPiecesByOwner, turn: PieceOwner): string {
  const position: Position = {
    board: new Array(81).fill(null),
    hands: {
      b: { P: 0, L: 0, N: 0, S: 0, G: 0, B: 0, R: 0, K: 0 },
      w: { P: 0, L: 0, N: 0, S: 0, G: 0, B: 0, R: 0, K: 0 },
    },
    turn: sideOf(turn),
  };
  board.forEach((cells, row) =>
    cells.forEach((piece, col) => {
      if (piece) position.board[squareOf(row, col)] = { ...KIND_OF[piece.type], side: sideOf(piece.owner) };
    }),
  );
  for (const owner of ['sente', 'gote'] as const) {
    for (const { type, count } of captured[owner]) position.hands[sideOf(owner)][KIND_OF[type].kind] += count;
  }
  return toSfen(position);
}

export function usiSquare(row: number, col: number): string {
  return `${9 - col}${RANKS[row]}`;
}

export function cellOfUsiSquare(square: string): { row: number; col: number } {
  return { row: RANKS.indexOf(square[1]), col: 9 - Number(square[0]) };
}

export function dropLetter(type: PieceType): Kind | undefined {
  const { kind, promoted } = KIND_OF[type];
  return promoted || type === '王' ? undefined : kind;
}
