'use client';

import Link from 'next/link';
import { ChevronRight, LayoutGrid, Save, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PlaybookNameField } from './PlaybookNameField';

export interface ResearchDraftStatus {
  moveCount: number;
  joinCount: number;
  isSaving: boolean;
  onSave: () => void;
  onDiscard: () => void;
}

interface ResearchHeaderProps {
  playbookName: string;
  isBusy: boolean;
  draft: ResearchDraftStatus;
  onRenamePlaybook: (name: string) => void;
  onResetLayout?: () => void;
}

export function ResearchHeader({ playbookName, isBusy, draft, onRenamePlaybook, onResetLayout }: ResearchHeaderProps) {
  const hasDraft = draft.moveCount + draft.joinCount > 0;

  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0 flex-1">
        <nav aria-label="パンくずリスト" className="flex items-center gap-1 text-xs text-brand-secondary-text">
          <Link href="/playbooks" className="hover:text-brand-primary-dark">
            マイ定跡
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>研究盤</span>
        </nav>
        <PlaybookNameField name={playbookName} isBusy={isBusy} onRename={onRenamePlaybook} />
      </div>
      <div className="flex items-center gap-2">
        {onResetLayout && (
          <Button variant="ghost" size="sm" onClick={onResetLayout}>
            <LayoutGrid aria-hidden="true" />
            レイアウト初期化
          </Button>
        )}
        {hasDraft && (
          <>
            <span
              className="flex h-8 items-center gap-1.5 rounded-full border border-dashed border-brand-secondary-text px-3 text-xs text-brand-secondary-text"
              aria-live="polite"
            >
              未保存の変更
              {draft.moveCount > 0 && <b className="text-brand-text">{draft.moveCount}手</b>}
              {draft.joinCount > 0 && <b className="text-brand-text">ノード追加 {draft.joinCount}</b>}
            </span>
            <Button variant="outline" size="sm" disabled={draft.isSaving} onClick={draft.onDiscard}>
              <Undo2 aria-hidden="true" />
              破棄
            </Button>
          </>
        )}
        <Button size="sm" disabled={!hasDraft || draft.isSaving} onClick={draft.onSave}>
          <Save aria-hidden="true" />
          {draft.isSaving ? '保存中' : '保存'}
        </Button>
      </div>
    </header>
  );
}
