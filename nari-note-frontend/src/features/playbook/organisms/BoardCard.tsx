'use client';

import { ChevronLeft, ChevronRight, ChevronsLeft, FlipVertical2 } from 'lucide-react';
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
  // 後手側から見るか
  isRotated: boolean;
  // 反転ボタンが押されているか
  isFlipped: boolean;
  // 表示中の局面が属するノードにまとめた局面。2 つ以上あるときだけ切り替えを出す
  nodeBoards?: { index: number; count: number; onSwitch: (offset: number) => void };
  onMove: (usi: string) => void;
  onFirst: () => void;
  onBack: () => void;
  onForward: () => void;
  onFlip: () => void;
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
  isRotated,
  isFlipped,
  nodeBoards,
  onMove,
  onFirst,
  onBack,
  onForward,
  onFlip,
}: BoardCardProps) {
  const board = (
    <ResearchBoard
      key={`${sfen}-${isRotated}`}
      sfen={sfen}
      legalMoves={legalMoves}
      lastMoveUsi={lastMoveUsi ?? undefined}
      size={size}
      disabled={disabled}
      isRotated={isRotated}
      onMove={onMove}
    />
  );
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
        <Button variant="outline" size="icon" aria-label="開始局面" disabled={!canBack} onClick={onFirst}>
          <ChevronsLeft aria-hidden="true" />
        </Button>
        <Button variant="outline" size="icon" aria-label="1手前" disabled={!canBack} onClick={onBack}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button variant="outline" size="icon" aria-label="1手後" disabled={!canForward} onClick={onForward}>
          <ChevronRight aria-hidden="true" />
        </Button>
        <Button variant={isFlipped ? 'default' : 'outline'} aria-pressed={isFlipped} title="盤の上下の入れ替え" onClick={onFlip}>
          <FlipVertical2 aria-hidden="true" />
          反転
        </Button>
        {nodeBoards && nodeBoards.count > 1 && (
          <div className="ml-2 flex items-center gap-1 border-l border-brand-border pl-3">
            <Button variant="outline" size="icon" aria-label="前の統合局面" disabled={disabled} onClick={() => nodeBoards.onSwitch(-1)}>
              <ChevronLeft aria-hidden="true" />
            </Button>
            <span className="min-w-16 text-center text-xs text-brand-secondary-text">
              統合局面 <b className="text-brand-text">{nodeBoards.index + 1}</b>/{nodeBoards.count}
            </span>
            <Button variant="outline" size="icon" aria-label="次の統合局面" disabled={disabled} onClick={() => nodeBoards.onSwitch(1)}>
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
