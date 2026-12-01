'use client';

import { Button } from '@/components/ui/button';

interface MergePickBarProps {
  targetName?: string;
  isBusy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function MergePickBar({ targetName, isBusy, onConfirm, onCancel }: MergePickBarProps) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2" role="status">
      <p className="min-w-0 flex-1 truncate text-sm text-orange-900">
        {targetName === undefined ? '追加先のノードを選択' : `「${targetName}」にこの局面を追加`}
      </p>
      <Button variant="outline" size="sm" onClick={onCancel}>
        キャンセル
      </Button>
      <Button size="sm" disabled={targetName === undefined || isBusy} onClick={onConfirm}>
        追加
      </Button>
    </div>
  );
}
