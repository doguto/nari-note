'use client';

import { ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft } from 'lucide-react';
import type { BoardSize } from '@/lib/kif-player';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ScaleToFit } from '@/components/molecules';
import { cn } from '@/lib/utils';
import { ResearchBoard } from './ResearchBoard';

export interface ForwardChoice {
  label: string;
  isDraft: boolean;
  // → で進む手
  isTarget: boolean;
}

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
  onMove: (usi: string) => void;
  onFirst: () => void;
  onBack: () => void;
  onForward: () => void;
  // 分かれ道で → の行き先を選ぶ。分かれていなければ空
  forwardChoices: ForwardChoice[];
  onChooseForward: (index: number) => void;
  onFlip: () => void;
}

function FlipIcon({ isFlipped }: { isFlipped: boolean }) {
  return (
    <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.5 4.5 10 6.5 11.3 19H1.7L3 6.5Z" fill={isFlipped ? 'none' : 'currentColor'} />
      <path d="M17.5 19.5 14 17.5 12.7 5h9.6L21 17.5Z" fill={isFlipped ? 'currentColor' : 'none'} />
    </svg>
  );
}

interface ForwardMenuProps {
  choices: ForwardChoice[];
  disabled: boolean;
  onChoose: (index: number) => void;
}

// 次の手がいくつあっても幅と高さが変わらないよう、→ で進む手だけを見せ、ほかは一覧から選ばせる
function ForwardMenu({ choices, disabled, onChoose }: ForwardMenuProps) {
  const targetIndex = choices.findIndex((c) => c.isTarget);
  const target = choices[targetIndex];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`→ の行き先: ${target?.label ?? ''}`}
          title="→ の行き先（↑↓ キーでも切り替え）"
          disabled={disabled}
          className="flex h-9 min-w-0 max-w-full items-center gap-1.5 rounded-md border border-brand-border bg-white pl-2.5 pr-1.5 text-sm font-bold text-brand-text hover:bg-brand-primary-light disabled:opacity-50"
        >
          <span className="truncate">{target?.label}</span>
          <span className="flex-none text-[11px] font-normal tabular-nums text-brand-secondary-text">
            {targetIndex + 1}/{choices.length}
          </span>
          <ChevronDown className="h-4 w-4 flex-none text-brand-secondary-text" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 w-48 overflow-y-auto border-brand-border bg-white">
        <DropdownMenuLabel className="text-xs text-brand-secondary-text">→ の行き先</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={String(targetIndex)} onValueChange={(v) => onChoose(Number(v))}>
          {choices.map((c, i) => (
            <DropdownMenuRadioItem
              key={i}
              value={String(i)}
              className="min-h-9 gap-2 text-sm text-brand-text focus:bg-brand-primary-light data-[state=checked]:bg-brand-primary-light"
            >
              <span className="flex-1 font-bold">{c.label}</span>
              {c.isDraft && (
                <span className="rounded-full border border-dashed border-brand-border px-1.5 text-[10px] leading-4 text-brand-secondary-text">未保存</span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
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
  onMove,
  onFirst,
  onBack,
  onForward,
  forwardChoices,
  onChooseForward,
  onFlip,
}: BoardCardProps) {
  // 反転のたびに盤を作り直すので、フォーカスを失わないようボタンは盤の外から重ねる
  const board = (
    <div className="relative">
      <ResearchBoard
        key={`${sfen}-${isRotated}`}
        sfen={sfen}
        legalMoves={legalMoves}
        lastMoveUsi={lastMoveUsi ?? undefined}
        size={size}
        disabled={disabled}
        isRotated={isRotated}
        lowerHandClassName="pr-16"
        onMove={onMove}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label="盤の反転"
        aria-pressed={isFlipped}
        title="盤の反転"
        className={cn(
          'absolute [&_svg]:size-[18px]',
          fit ? 'bottom-1.5 right-6 h-8 w-8' : 'bottom-px right-5',
          isFlipped
            ? 'bg-brand-primary-light text-brand-primary-dark hover:bg-brand-primary-light hover:text-brand-primary-dark'
            : 'text-brand-secondary-text hover:bg-brand-bg-light hover:text-brand-text',
        )}
        onClick={onFlip}
      >
        <FlipIcon isFlipped={isFlipped} />
      </Button>
    </div>
  );
  const moveButtonClass = fit ? undefined : 'h-11 w-11';
  return (
    <section
      aria-label="盤面"
      className={cn(
        'flex flex-col gap-3',
        fit ? 'min-h-0 flex-1' : 'rounded-xl border border-brand-border bg-white px-3 py-3 shadow-sm sm:px-4',
      )}
    >
      {fit ? <ScaleToFit className="flex-1">{board}</ScaleToFit> : <div className="flex justify-center">{board}</div>}
      {/* 次の手の有無でボタンが動かないよう、ボタンを中央の列に固定し、行き先は右の列に置く */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <div />
        <div className="flex gap-2">
          <Button variant="outline" size="icon" aria-label="開始局面" className={moveButtonClass} disabled={!canBack} onClick={onFirst}>
            <ChevronsLeft aria-hidden="true" />
          </Button>
          <Button variant="outline" size="icon" aria-label="1手前" title="1手前（Shift + ← で前のノード）" className={moveButtonClass} disabled={!canBack} onClick={onBack}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button variant="outline" size="icon" aria-label="1手後" title="1手後（Shift + → で次のノード）" className={moveButtonClass} disabled={!canForward} onClick={onForward}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <div className="min-w-0">
          {forwardChoices.length > 0 && <ForwardMenu choices={forwardChoices} disabled={disabled} onChoose={onChooseForward} />}
        </div>
      </div>
    </section>
  );
}
