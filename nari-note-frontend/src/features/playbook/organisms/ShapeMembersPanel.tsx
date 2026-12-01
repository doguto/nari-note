'use client';

import { Button } from '@/components/ui/button';
import type { PlaybookMemberDto } from '@/lib/api/types';
import { cn } from '@/lib/utils';
import { DiffMiniBoard } from './DiffMiniBoard';
import { ResearchPanel } from './ResearchPanel';

interface ShapeMembersPanelProps {
  plain?: boolean;
  currentSfen: string;
  members: PlaybookMemberDto[];
  isBusy: boolean;
  onView: (boardId: string) => void;
  onSplit: (boardId: string) => void;
}

export function ShapeMembersPanel({ plain, currentSfen, members, isBusy, onView, onSplit }: ShapeMembersPanelProps) {
  if (members.length <= 1) return null;

  return (
    <ResearchPanel plain={plain} title="統合局面" note={`${members.length}局面`}>
      <ul className="grid grid-cols-2 gap-2">
        {members.map((m) => (
          <li
            key={m.boardId}
            className={cn('flex flex-col items-center gap-2 rounded-lg border p-2.5', m.isCurrent ? 'border-brand-primary-dark' : 'border-brand-border/60')}
          >
            <span className="self-start rounded-md bg-brand-primary-light px-2 py-0.5 text-xs font-bold text-brand-text">
              {m.isCurrent ? '表示中' : m.isRepresentative ? '代表局面' : 'メンバー'}
            </span>
            <DiffMiniBoard baseSfen={currentSfen} sfen={m.sfen} size="sm" />
            <div className="flex gap-1 self-stretch justify-end">
              {!m.isCurrent && (
                <Button size="sm" variant="ghost" onClick={() => onView(m.boardId)}>
                  盤面表示
                </Button>
              )}
              <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => onSplit(m.boardId)}>
                分離
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </ResearchPanel>
  );
}
