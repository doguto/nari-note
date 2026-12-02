import { type KifMove, parseKif } from '@/lib/kif-player';
import { INITIAL_BOARD } from '@/lib/kif-player/constants';
import { boardToSfen, dropLetter } from './sfen';
import { destinationOf, fromSfen, legalMoves, moveLabel, play, toSfen } from './shogiRules';

export interface KifuMove {
  usi: string;
  label: string;
  // 指した後の局面
  sfen: string;
}

export interface Kifu {
  startSfen: string;
  moves: KifuMove[];
  sentePlayer?: string;
  gotePlayer?: string;
}

export type ReadKifuResult = { kifu: Kifu } | { error: string };

const RANKS = 'abcdefghi';

function toUsi(move: KifMove): string | null {
  const to = `${move.toCol}${RANKS[move.toRow - 1]}`;
  if (move.isDrop) {
    const letter = dropLetter(move.piece);
    return letter ? `${letter}*${to}` : null;
  }
  if (move.fromCol === undefined || move.fromRow === undefined) return null;
  return `${move.fromCol}${RANKS[move.fromRow - 1]}${to}${move.isPromote ? '+' : ''}`;
}

export function readKifu(text: string): ReadKifuResult {
  const game = parseKif(text.replace(/\r\n?/g, '\n'));
  if (game.moves.length === 0) return { error: '棋譜を読み取れませんでした。KIF 形式の棋譜を入力してください。' };

  const initial = game.initialPosition ?? { board: INITIAL_BOARD, captured: { sente: [], gote: [] } };
  // ツリーの局面と文字列のまま比べるので、研究盤で指したときと同じ形の SFEN にそろえる
  const startSfen = toSfen(fromSfen(boardToSfen(initial.board, initial.captured, game.firstTurn)));

  const moves: KifuMove[] = [];
  let current = startSfen;
  let previousTo: number | undefined;
  for (const [i, kifMove] of game.moves.entries()) {
    const usi = toUsi(kifMove);
    if (!usi || !legalMoves(current).includes(usi)) return { error: `${i + 1}手目を読み取れませんでした。` };
    const label = moveLabel(current, usi, previousTo);
    current = play(current, usi);
    previousTo = destinationOf(usi);
    moves.push({ usi, label, sfen: current });
  }
  return { kifu: { startSfen, moves, sentePlayer: game.sentePlayer, gotePlayer: game.gotePlayer } };
}

export function positionAt(kifu: Kifu, ply: number): string {
  return ply === 0 ? kifu.startSfen : kifu.moves[ply - 1].sfen;
}

// KIF は Shift_JIS、KIFU は UTF-8 で書かれることが多い
export function decodeKifuFile(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('shift_jis').decode(buffer);
  }
}
