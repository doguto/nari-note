'use client';

import { ChevronLeft, ChevronRight, ChevronsLeft } from 'lucide-react';
import type { BoardSize } from '@/lib/kif-player';
import { Button } from '@/components/ui/button';
import { ResearchBoard } from './ResearchBoard';

interface BoardCardProps {
  sfen: string;
  legalMoves: string[];
  lastMoveUsi?: string | null;
  size: BoardSize;
  disabled: boolean;
  canBack: boolean;
  canForward: boolean;
  onMove: (usi: string) => void;
  onFirst: () => void;
  onBack: () => void;
  onForward: () => void;
}

export function BoardCard({
  sfen,
  legalMoves,
  lastMoveUsi,
  size,
  disabled,
  canBack,
  canForward,
  onMove,
  onFirst,
  onBack,
  onForward,
}: BoardCardProps) {
  return (
    <section aria-label="盤面" className="flex flex-col gap-3 rounded-xl border border-brand-border bg-white px-3 py-3 shadow-sm sm:px-4">
      <div className="flex justify-center">
        <ResearchBoard
          key={sfen}
          sfen={sfen}
          legalMoves={legalMoves}
          lastMoveUsi={lastMoveUsi ?? undefined}
          size={size}
          disabled={disabled}
          onMove={onMove}
        />
      </div>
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
      </div>
    </section>
  );
}
