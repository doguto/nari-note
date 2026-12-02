'use client';

import { useMemo } from 'react';
import type { PieceOwner } from '@/lib/kif-player';
import { KOMA_LABEL_MAP, PROMOTED_PIECES } from '@/lib/kif-player/constants';
import { cn } from '@/lib/utils';
import { flipSfen } from '../utils/shogiRules';
import { type DiffHand, type DiffMark, diffBoards } from '../utils/boardDiff';

interface DiffMiniBoardProps {
  baseSfen: string;
  sfen: string;
  size?: 'sm' | 'md';
  // 後手側から見る
  isRotated?: boolean;
  className?: string;
}

const markClass: Record<DiffMark, string> = {
  added: 'bg-green-300 shadow-[inset_0_0_0_1.5px_var(--color-green-700)]',
  removed: 'bg-red-200 shadow-[inset_0_0_0_1.5px_var(--color-red-700)]',
};

const sizeClass = {
  sm: { cell: 'h-[13px] w-[13px] text-[9px]', hand: 'h-3.5 text-[9px]' },
  md: { cell: 'h-4 w-4 text-[10px]', hand: 'h-4 text-[10px]' },
};

function Hands({ hands, owner, mark, size }: { hands: DiffHand[]; owner: PieceOwner; mark: string; size: 'sm' | 'md' }) {
  return (
    <div className={cn('flex items-center gap-0.5 font-koma font-bold text-shogi-ink', sizeClass[size].hand, owner === 'gote' ? 'justify-start' : 'justify-end')}>
      <span className="text-brand-secondary-text">{mark}</span>
      {hands.map((h) => (
        <span
          key={`${h.type}-${h.mark ?? ''}`}
          className={cn('px-px leading-none', h.mark && markClass[h.mark], h.mark === 'removed' && 'line-through opacity-60')}
        >
          {KOMA_LABEL_MAP[h.type]}
          {h.count > 1 && h.count}
        </span>
      ))}
    </div>
  );
}

// 差分は sfen の局面に、base の局面から増えた駒を緑、消えた駒を赤で重ねて描く
export function DiffMiniBoard({ baseSfen, sfen, size = 'md', isRotated = false, className }: DiffMiniBoardProps) {
  const diff = useMemo(
    () => (isRotated ? diffBoards(flipSfen(baseSfen), flipSfen(sfen)) : diffBoards(baseSfen, sfen)),
    [baseSfen, sfen, isRotated],
  );
  const { cell } = sizeClass[size];

  return (
    <div role="img" aria-label="差分の盤面" className={cn('inline-flex flex-col gap-0.5', className)}>
      <Hands hands={diff.hands.gote} owner="gote" mark={isRotated ? '▲' : '△'} size={size} />
      <div className="grid grid-cols-9 gap-px border-[1.5px] border-shogi-line bg-shogi-line">
        {diff.cells.flat().map(({ piece, mark }, i) => (
          <div
            key={i}
            className={cn(
              'flex items-center justify-center font-koma font-bold leading-none',
              cell,
              mark ? markClass[mark] : 'bg-shogi-board',
            )}
          >
            {piece && (
              <span
                className={cn(
                  PROMOTED_PIECES.has(piece.type) ? 'text-shogi-promoted' : 'text-shogi-ink',
                  piece.owner === 'gote' && 'rotate-180',
                  mark === 'removed' && 'line-through opacity-45',
                )}
              >
                {KOMA_LABEL_MAP[piece.type]}
              </span>
            )}
          </div>
        ))}
      </div>
      <Hands hands={diff.hands.sente} owner="sente" mark={isRotated ? '△' : '▲'} size={size} />
    </div>
  );
}

export function DiffLegend() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex items-center gap-1">
        <span className={cn('h-2.5 w-2.5', markClass.added)} aria-hidden="true" />
        増えた駒
      </span>
      <span className="flex items-center gap-1">
        <span className={cn('h-2.5 w-2.5', markClass.removed)} aria-hidden="true" />
        消えた駒
      </span>
    </span>
  );
}
