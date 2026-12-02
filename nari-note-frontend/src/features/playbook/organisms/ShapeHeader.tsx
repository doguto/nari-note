'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, CopyPlus, MoreHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

interface ShapeHeaderProps {
  // 表示中の局面を見分けるキー。局面が変わったら入力欄を作り直す
  sfen: string;
  name: string;
  nameSuggestions: string[];
  isDraft: boolean;
  canDelete: boolean;
  isBusy: boolean;
  similarCount: number;
  // 表示中の局面が属するノードにまとめた局面。2 つ以上あるときだけ切り替えを出す
  nodeBoards: { index: number; count: number; onSwitch: (offset: number) => void };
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

// 名前を付けるとノードになるので、入力途中では反映せず、Enter かフォーカスを外したときだけ送る
function NameField({ name, nameSuggestions, isBusy, onRename }: NameFieldProps) {
  const [value, setValue] = useState(name);
  const [isFocused, setIsFocused] = useState(false);
  const confirm = () => {
    if (value.trim() !== name && !isBusy) onRename(value.trim());
  };

  return (
    <div className="relative min-w-0 flex-1">
      <label htmlFor="position-name" className="sr-only">
        局面名
      </label>
      <input
        id="position-name"
        type="text"
        value={value}
        placeholder="名前なし"
        maxLength={100}
        className="h-8 w-full rounded-md border border-transparent bg-transparent px-1.5 text-[15px] font-bold text-brand-text placeholder:font-normal placeholder:text-brand-secondary-text hover:border-brand-border focus:border-brand-primary-dark focus:outline-none"
        onChange={(e) => setValue(e.target.value)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setIsFocused(false);
          confirm();
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') e.currentTarget.blur();
          else if (e.key === 'Escape') setValue(name);
        }}
      />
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

export function ShapeHeader({
  sfen,
  name,
  nameSuggestions,
  isDraft,
  canDelete,
  isBusy,
  similarCount,
  nodeBoards,
  onRename,
  onDelete,
  onShowSimilar,
  onStartMerge,
}: ShapeHeaderProps) {
  return (
    <section aria-label="この局面" className="flex items-center gap-1.5 rounded-xl border border-brand-border bg-white p-1.5 shadow-sm">
      <NameField key={`${sfen}-${name}`} name={name} nameSuggestions={nameSuggestions} isBusy={isBusy} onRename={onRename} />
      {nodeBoards.count > 1 && (
        <div
          role="group"
          aria-label="統合局面"
          className="flex h-[30px] flex-none items-center rounded-full border border-brand-primary-muted bg-brand-primary-light px-0.5 text-brand-text"
        >
          <Button
            variant="ghost"
            size="icon"
            aria-label="前の統合局面"
            className="h-[26px] w-[26px] rounded-full hover:bg-white/60"
            disabled={isBusy}
            onClick={() => nodeBoards.onSwitch(-1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span className="whitespace-nowrap text-xs font-bold">
            統合 {nodeBoards.index + 1}/{nodeBoards.count}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="次の統合局面"
            className="h-[26px] w-[26px] rounded-full hover:bg-white/60"
            disabled={isBusy}
            onClick={() => nodeBoards.onSwitch(1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      )}
      {similarCount > 0 && (
        <button
          type="button"
          className="flex h-[22px] flex-none items-center rounded-full border border-orange-200 bg-orange-50 px-2 text-[11px] font-bold text-orange-800 hover:border-orange-700"
          onClick={onShowSimilar}
        >
          類似 {similarCount}
        </button>
      )}
      {isDraft && (
        <span className="flex h-[22px] flex-none items-center rounded-full border border-dashed border-brand-secondary-text px-2 text-[11px] text-brand-secondary-text">
          未保存
        </span>
      )}
      {/* 削除の確認ダイアログを開くので、メニュー側でフォーカスとポインターを奪わない */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="その他の操作" className="h-8 w-8 flex-none" disabled={isBusy}>
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onStartMerge}>
            <CopyPlus aria-hidden="true" />
            ノードに追加
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!canDelete} className="text-red-700 focus:text-red-700" onSelect={onDelete}>
            <Trash2 aria-hidden="true" />
            削除
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </section>
  );
}
