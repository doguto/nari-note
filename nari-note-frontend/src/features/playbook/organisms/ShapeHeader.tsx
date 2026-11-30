'use client';

import { useState } from 'react';
import { GitMerge, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ShapeHeaderProps {
  // 表示中の局面を見分けるキー。局面が変わったら入力欄を作り直す
  sfen: string;
  name: string;
  nameSuggestions: string[];
  isDraft: boolean;
  canDelete: boolean;
  canMerge: boolean;
  isBusy: boolean;
  similarCount: number;
  onRename: (name: string) => void;
  onDelete: () => void;
  onShowSimilar: () => void;
  onStartMerge: () => void;
}

interface NameFieldProps {
  name: string;
  nameSuggestions: string[];
  isBusy: boolean;
  onRename: (name: string) => void;
}

// 名前を付けるとノードになるので、入力途中では反映せず確定したときだけ送る
function NameField({ name, nameSuggestions, isBusy, onRename }: NameFieldProps) {
  const [value, setValue] = useState(name);
  const [isFocused, setIsFocused] = useState(false);
  const isDirty = value.trim() !== name;
  const confirm = () => {
    if (isDirty && !isBusy) onRename(value.trim());
  };

  return (
    <div className="relative flex gap-2">
      <input
        id="position-name"
        type="text"
        value={value}
        placeholder="未設定"
        maxLength={100}
        className="h-10 min-w-0 flex-1 rounded-lg border border-brand-border bg-white px-3 text-base font-bold text-brand-text placeholder:font-normal placeholder:text-brand-secondary-text focus:border-2 focus:border-brand-primary-dark focus:px-[11px] focus:outline-none"
        onChange={(e) => setValue(e.target.value)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') confirm();
          else if (e.key === 'Escape') setValue(name);
        }}
      />
      <Button className="h-10 flex-none px-4" disabled={!isDirty || isBusy} onClick={confirm}>
        確定
      </Button>
      {/* 候補は重ねて出し、盤の位置を動かさない */}
      {isFocused && nameSuggestions.length > 0 && (
        <div className="absolute inset-x-0 top-full z-10 mt-2 rounded-xl border border-brand-border bg-white p-3 shadow-lg">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex items-center gap-1 text-xs text-brand-secondary-text">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              候補
            </span>
            {nameSuggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="h-7 rounded-full border border-brand-border bg-brand-bg-light/50 px-2.5 text-xs text-brand-text hover:border-brand-primary-dark hover:bg-brand-primary-light"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setValue(s);
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// 局面によって並びを変えず、中身と札だけを変える
export function ShapeHeader({
  sfen,
  name,
  nameSuggestions,
  isDraft,
  canDelete,
  canMerge,
  isBusy,
  similarCount,
  onRename,
  onDelete,
  onShowSimilar,
  onStartMerge,
}: ShapeHeaderProps) {
  return (
    <section aria-label="この局面" className="flex flex-col gap-1.5 rounded-xl border border-brand-border bg-white px-3 pb-3 pt-2.5 shadow-sm">
      <div className="flex h-7 items-center gap-2">
        <label htmlFor="position-name" className="text-xs font-bold text-brand-secondary-text">
          局面名
        </label>
        {similarCount > 0 && (
          <button
            type="button"
            className="ml-auto flex h-[22px] items-center rounded-full border border-orange-200 bg-orange-50 px-2.5 text-[11px] font-bold text-orange-800 hover:border-orange-700"
            onClick={onShowSimilar}
          >
            類似 {similarCount}
          </button>
        )}
        <span
          className={cn(
            'flex h-[22px] items-center rounded-full px-2.5 text-[11px] text-brand-secondary-text',
            similarCount === 0 && 'ml-auto',
            isDraft ? 'border border-dashed border-brand-secondary-text bg-white' : 'bg-brand-bg-light',
          )}
        >
          {isDraft ? '未保存' : '保存済み'}
        </span>
        <Button
          variant="ghost"
          size="icon"
          aria-label="ノードに統合"
          title="ノードに統合"
          className="h-7 w-7"
          disabled={!canMerge || isBusy}
          onClick={onStartMerge}
        >
          <GitMerge className="h-4 w-4" aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="削除" className="h-7 w-7" disabled={!canDelete || isBusy} onClick={onDelete}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <NameField key={`${sfen}-${name}`} name={name} nameSuggestions={nameSuggestions} isBusy={isBusy} onRename={onRename} />
    </section>
  );
}
