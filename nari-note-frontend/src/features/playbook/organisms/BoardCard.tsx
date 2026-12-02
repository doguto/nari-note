'use client';

import { ChevronLeft, ChevronRight, ChevronsLeft } from 'lucide-react';
import type { BoardSize } from '@/lib/kif-player';
import { Button } from '@/components/ui/button';
import { ScaleToFit } from '@/components/molecules';
import { cn } from '@/lib/utils';
import { ResearchBoard } from './ResearchBoard';

interface BoardCardProps {
  sfen: string;
  legalMoves: string[];
  lastMoveUsi?: string | null;
  size: BoardSize;
  // 枠を持たず、置かれた場所いっぱいに盤を拡縮する
  fit?: boolean;
  disabled: boolean;
  canBack: boolean;
  canForward: boolean;
  // 左右のボタンがノード単位で動くか。棋譜をたどっている間は 1 手ずつ動く
  movesByNode: boolean;
  // 後手側から見るか
  isRotated: boolean;
  // 反転ボタンが押されているか
  isFlipped: boolean;
  onMove: (usi: string) => void;
  onFirst: () => void;
  onBack: () => void;
  onForward: () => void;
  onFlip: () => void;
}

function FlipIcon({ isFlipped }: { isFlipped: boolean }) {
  return (
    <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.5 4.5 10 6.5 11.3 19H1.7L3 6.5Z" fill={isFlipped ? 'none' : 'currentColor'} />
      <path d="M17.5 19.5 14 17.5 12.7 5h9.6L21 17.5Z" fill={isFlipped ? 'currentColor' : 'none'} />
    </svg>
  );
}

export function BoardCard({
  sfen,
  legalMoves,
  lastMoveUsi,
  size,
  fit = false,
  disabled,
  canBack,
  canForward,
  movesByNode,
  isRotated,
  isFlipped,
  onMove,
  onFirst,
  onBack,
  onForward,
  onFlip,
}: BoardCardProps) {
  // 反転のたびに盤を作り直すので、フォーカスを失わないようボタンは盤の外から重ねる
  const board = (
    <div className="relative">
      <ResearchBoard
        key={`${sfen}-${isRotated}`}
        sfen={sfen}
        legalMoves={legalMoves}
        lastMoveUsi={lastMoveUsi ?? undefined}
        size={size}
        disabled={disabled}
        isRotated={isRotated}
        lowerHandClassName="pr-16"
        onMove={onMove}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label="盤の反転"
        aria-pressed={isFlipped}
        title="盤の反転"
        className={cn(
          'absolute [&_svg]:size-[18px]',
          fit ? 'bottom-1.5 right-6 h-8 w-8' : 'bottom-px right-5',
          isFlipped
            ? 'bg-brand-primary-light text-brand-primary-dark hover:bg-brand-primary-light hover:text-brand-primary-dark'
            : 'text-brand-secondary-text hover:bg-brand-bg-light hover:text-brand-text',
        )}
        onClick={onFlip}
      >
        <FlipIcon isFlipped={isFlipped} />
      </Button>
    </div>
  );
  const moveButtonClass = fit ? undefined : 'h-11 w-11';
  return (
    <section
      aria-label="盤面"
      className={cn(
        'flex flex-col gap-3',
        fit ? 'min-h-0 flex-1' : 'rounded-xl border border-brand-border bg-white px-3 py-3 shadow-sm sm:px-4',
      )}
    >
      {fit ? <ScaleToFit className="flex-1">{board}</ScaleToFit> : <div className="flex justify-center">{board}</div>}
      <div className="flex justify-center gap-2">
        <Button variant="outline" size="icon" aria-label="開始局面" className={moveButtonClass} disabled={!canBack} onClick={onFirst}>
          <ChevronsLeft aria-hidden="true" />
        </Button>
        <Button variant="outline" size="icon" aria-label={movesByNode ? '前のノード' : '1手前'} className={moveButtonClass} disabled={!canBack} onClick={onBack}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button variant="outline" size="icon" aria-label={movesByNode ? '次のノード' : '1手後'} className={moveButtonClass} disabled={!canForward} onClick={onForward}>
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}
