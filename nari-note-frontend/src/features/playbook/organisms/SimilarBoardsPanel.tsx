'use client';

import { Button } from '@/components/ui/button';
import type { PlaybookSimilarBoardDto } from '@/lib/api/types';
import { DiffLegend, DiffMiniBoard } from './DiffMiniBoard';
import { ResearchPanel } from './ResearchPanel';

interface SimilarBoardsPanelProps {
  plain?: boolean;
  currentSfen: string;
  isRotated: boolean;
  similar: PlaybookSimilarBoardDto[];
  isBusy: boolean;
  onView: (boardId: string) => void;
  onMerge: (boardId: string) => void;
}

// 盤面の違いが少ないノードを出す。同じ形かどうかはユーザーが決める
export function SimilarBoardsPanel({ plain, currentSfen, isRotated, similar, isBusy, onView, onMerge }: SimilarBoardsPanelProps) {
  if (similar.length === 0) return null;

  return (
    <ResearchPanel plain={plain} title="類似局面" note={<DiffLegend />}>
      <ul className="flex flex-col gap-2">
        {similar.map((s) => (
          <li key={s.boardId} className="flex items-center gap-3.5 rounded-lg border border-brand-border/60 p-2.5">
            <DiffMiniBoard isRotated={isRotated} baseSfen={currentSfen} sfen={s.sfen} className="flex-none" />
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 self-stretch">
              <span className="flex items-center gap-1.5 text-sm font-bold text-brand-text">
                {s.nodeName || '名前なし'}
                {s.isFlipped && <span className="rounded-full bg-sky-50 px-2 text-[11px] font-bold leading-5 text-sky-800">反転</span>}
              </span>
              <div className="flex flex-wrap justify-end gap-1">
                <Button size="sm" variant="ghost" onClick={() => onView(s.boardId)}>
                  盤面表示
                </Button>
                <Button size="sm" disabled={isBusy} onClick={() => onMerge(s.boardId)}>
                  統合
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </ResearchPanel>
  );
}
