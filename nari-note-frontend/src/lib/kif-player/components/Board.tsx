'use client';

import { cn } from '@/lib/utils';
import type { BoardState, BoardSize } from '../types';
import { COLUMN_LABELS, ROW_LABELS } from '../constants';
import { KomaImage } from './KomaImage';
import { StarPoints } from './StarPoints';

interface BoardProps {
  board: BoardState;
  size?: BoardSize;
  className?: string;
  highlightCell?: { colIndex: number; rowIndex: number };
  selectedCell?: { row: number; col: number } | null;
  markedCells?: { row: number; col: number }[];
  onCellClick?: (row: number, col: number) => void;
  // 後手側から見た盤として、筋と段の表示を逆順にする。駒の並びは呼び出し側で回しておく
  isRotated?: boolean;
}

function getSizeClasses(size: BoardSize = 'md') {
  switch (size) {
    case 'sm': return { cellW: 'w-6', cellH: 'h-6', labelW: 'w-4', text: 'text-xs', pieceSize: 20 };
    case 'lg': return { cellW: 'w-10', cellH: 'h-10', labelW: 'w-6', text: 'text-lg', pieceSize: 36 };
    default:   return { cellW: 'w-8', cellH: 'h-8', labelW: 'w-5', text: 'text-sm', pieceSize: 28 };
  }
}

export function Board({ board, size = 'md', className, highlightCell, selectedCell, markedCells, onCellClick, isRotated = false }: BoardProps) {
  const columnLabels = isRotated ? [...COLUMN_LABELS].reverse() : COLUMN_LABELS;
  const rowLabels = isRotated ? [...ROW_LABELS].reverse() : ROW_LABELS;
  const { cellW, cellH, labelW, text, pieceSize } = getSizeClasses(size);

  return (
    <div className={cn('inline-block', className)}>
      {/* 列ラベル */}
      <div className="flex">
        {columnLabels.map((l) => (
          <div key={l} className={cn('flex items-center justify-center font-koma text-shogi-line', cellW, cellH, text)}>
            {l}
          </div>
        ))}
        <div className={labelW} />
      </div>

      <div className="flex items-stretch">
        {/* 盤面 */}
        <div className="relative border-2 border-shogi-line!">
          {/* Layer 1: グリッド線 + ハイライト背景 */}
          <div className="grid grid-cols-9">
            {Array.from({ length: 81 }, (_, idx) => {
              const ci = idx % 9;
              const ri = Math.floor(idx / 9);
              const isHL = highlightCell?.colIndex === ci && highlightCell?.rowIndex === ri;
              return (
                <div
                  key={idx}
                  className={cn(
                    cellW, cellH,
                    ci < 8 && 'border-r border-shogi-line!',
                    ri < 8 && 'border-b border-shogi-line!',
                    isHL ? 'bg-shogi-highlight' : 'bg-shogi-board',
                  )}
                />
              );
            })}
          </div>

          <StarPoints />

          {/* Layer 2: 駒の文字 */}
          <div className="absolute inset-0 grid grid-cols-9">
            {board.flat().map((piece, idx) => {
              const ci = idx % 9;
              const ri = Math.floor(idx / 9);
              const isSel = selectedCell?.row === ri && selectedCell?.col === ci;
              const isMarked = markedCells?.some((c) => c.row === ri && c.col === ci);
              return (
                <div
                  key={idx}
                  className={cn(
                    'relative flex items-center justify-center',
                    cellW, cellH,
                    onCellClick && 'cursor-pointer',
                    isSel && 'bg-yellow-300/70',
                  )}
                  onClick={() => onCellClick?.(ri, ci)}
                >
                  {isMarked && (
                    <span className="absolute w-1/3 h-1/3 rounded-full bg-brand-primary/50 pointer-events-none" aria-hidden="true" />
                  )}
                  {piece && (
                    <KomaImage
                      type={piece.type}
                      owner={piece.owner}
                      size={pieceSize}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 段ラベル */}
        <div className="flex flex-col">
          {rowLabels.map((l) => (
            <div key={l} className={cn('flex items-center justify-center font-koma text-shogi-line', cellH, labelW, text)}>
              {l}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
