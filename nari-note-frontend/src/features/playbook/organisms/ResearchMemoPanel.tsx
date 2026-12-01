'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ResearchPanel } from './ResearchPanel';

interface ResearchMemoPanelProps {
  plain?: boolean;
  memo: string;
  isBusy: boolean;
  onSave: (memo: string) => void;
}

const MAX_LENGTH = 2000;

// 研究メモは形ごとに 1 つで、まとめた局面すべてで共有する。名前と同じく保存を押したときだけ送る
export function ResearchMemoPanel({ plain, memo, isBusy, onSave }: ResearchMemoPanelProps) {
  const [value, setValue] = useState(memo);
  const isDirty = value !== memo;

  return (
    <ResearchPanel plain={plain} title="研究メモ">
      <textarea
        value={value}
        rows={5}
        maxLength={MAX_LENGTH}
        aria-label="研究メモ"
        placeholder="狙い、結論、気になる変化"
        className="resize-y rounded-lg border border-brand-border px-3 py-2 text-sm leading-relaxed text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-primary-light"
        onChange={(e) => setValue(e.target.value)}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs tabular-nums text-brand-secondary-text">
          {value.length} / {MAX_LENGTH}
        </span>
        <Button size="sm" variant="outline" disabled={!isDirty || isBusy} onClick={() => onSave(value)}>
          保存
        </Button>
      </div>
    </ResearchPanel>
  );
}
