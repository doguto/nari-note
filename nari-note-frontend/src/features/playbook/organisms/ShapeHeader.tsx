'use client';

import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CopyPlus, MoreHorizontal, Trash2, Workflow } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { PlaybookNodeSize } from '@/lib/api/types';
import { NODE_SIZE_OPTIONS } from '../utils/nodeSize';

interface ShapeHeaderProps {
  // 表示中の局面を見分けるキー。局面が変わったら入力欄を作り直す
  sfen: string;
  name: string;
  // 名前の入力中に出す、この局面を加えられる既存のノード
  existingNodes: ExistingNode[];
  size: PlaybookNodeSize;
  isDraft: boolean;
  canDelete: boolean;
  isBusy: boolean;
  similarCount: number;
  // 表示中の局面が属するノードにまとめた局面。2 つ以上あるときだけ切り替えを出す
  nodeBoards: { index: number; count: number; onSwitch: (offset: number) => void };
  onRename: (name: string) => void;
  onJoin: (nodeId: number) => void;
  onResize: (size: PlaybookNodeSize) => void;
  onDelete: () => void;
  onShowSimilar: () => void;
  onStartMerge: () => void;
}

export interface ExistingNode {
  id: number;
  name: string;
}

interface NameFieldProps {
  name: string;
  existingNodes: ExistingNode[];
  isBusy: boolean;
  onRename: (name: string) => void;
  onJoin: (nodeId: number) => void;
}

const EXISTING_NODE_LIMIT = 8;

// 名前を付けるとノードになるので、入力途中では反映せず、Enter かフォーカスを外したときだけ送る
function NameField({ name, existingNodes, isBusy, onRename, onJoin }: NameFieldProps) {
  const [value, setValue] = useState(name);
  const [isFocused, setIsFocused] = useState(false);
  // 既存のノードを選んだときは、入力途中の名前で名前を付けない
  const isJoining = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const confirm = () => {
    if (isJoining.current) return;
    if (value.trim() !== name && !isBusy) onRename(value.trim());
  };
  const query = value.trim();
  const matchedNodes = existingNodes.filter((n) => n.name.includes(query)).slice(0, EXISTING_NODE_LIMIT);

  return (
    <div className="relative min-w-0 flex-1">
      <label htmlFor="position-name" className="sr-only">
        局面名
      </label>
      <input
        ref={inputRef}
        id="position-name"
        type="text"
        value={value}
        placeholder="名前なし"
        maxLength={100}
        className="h-8 w-full rounded-md border border-transparent bg-transparent px-1.5 text-[15px] font-bold text-brand-text placeholder:font-normal placeholder:text-brand-secondary-text hover:border-brand-border focus:border-brand-primary-dark focus:outline-none"
        onChange={(e) => setValue(e.target.value)}
        onFocus={() => {
          isJoining.current = false;
          setIsFocused(true);
        }}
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
      {/* 既存ノードは重ねて出し、盤の位置を動かさない */}
      {isFocused && matchedNodes.length > 0 && (
        <div className="absolute inset-x-0 top-full z-10 mt-2 flex flex-col gap-1 rounded-xl border border-brand-border bg-white p-3 shadow-lg">
          <span className="flex items-center gap-1 text-xs text-brand-secondary-text">
            <Workflow className="h-3.5 w-3.5" aria-hidden="true" />
            既存ノードに追加
          </span>
          <ul className="flex flex-col">
            {matchedNodes.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  disabled={isBusy}
                  className="w-full truncate rounded-md px-2 py-1.5 text-left text-sm text-brand-text hover:bg-brand-primary-light disabled:opacity-50"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    isJoining.current = true;
                    onJoin(n.id);
                    inputRef.current?.blur();
                  }}
                >
                  {n.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ShapeHeader({
  sfen,
  name,
  existingNodes,
  size,
  isDraft,
  canDelete,
  isBusy,
  similarCount,
  nodeBoards,
  onRename,
  onJoin,
  onResize,
  onDelete,
  onShowSimilar,
  onStartMerge,
}: ShapeHeaderProps) {
  return (
    <section aria-label="この局面" className="flex items-center gap-1.5 rounded-xl border border-brand-border bg-white p-1.5 shadow-sm">
      <NameField
        key={`${sfen}-${name}`}
        name={name}
        existingNodes={existingNodes}
        isBusy={isBusy}
        onRename={onRename}
        onJoin={onJoin}
      />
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
          <DropdownMenuLabel className="text-xs font-normal text-brand-secondary-text">ノードのサイズ</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={size}
            onValueChange={(value) => {
              if (value !== size) onResize(value as PlaybookNodeSize);
            }}
          >
            {NODE_SIZE_OPTIONS.map((o) => (
              <DropdownMenuRadioItem key={o.value} value={o.value}>
                {o.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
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
