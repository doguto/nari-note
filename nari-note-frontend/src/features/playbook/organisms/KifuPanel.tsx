'use client';

import { useEffect, useRef, useState } from 'react';
import { FileUp, ListPlus, Loader2, Play, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { MoveQuality } from '../hooks/useKifuAnalysis';
import type { Kifu } from '../utils/kifu';
import { EvalGraph, QUALITY_LABEL } from './EvalGraph';

// 棋譜の手の局面が、保存済みの定跡か保存していない手にあるか
export type KifuMoveState = 'saved' | 'draft';

interface KifuPanelProps {
  kifu: Kifu | null;
  // 棋譜の手順の上にいるときの手数。外れていれば null
  currentPly: number | null;
  moveStates: (KifuMoveState | undefined)[];
  // ツリーにある局面から初めて外れた手の手数
  deviationPly?: number;
  // 追加できないときの理由
  addBlockedReason?: string;
  analysis: {
    isAvailable: boolean;
    scores: (number | undefined)[];
    qualities: (MoveQuality | undefined)[];
    isRunning: boolean;
    hasError: boolean;
    onStart: () => void;
    onStop: () => void;
  };
  disabled: boolean;
  // 読み取れなければエラーの文言を返す
  onLoad: (text: string) => string | undefined;
  onLoadFile: (file: File) => Promise<string | undefined>;
  onSelectPly: (ply: number) => void;
  onAddToTree: () => void;
  onClose: () => void;
}

export function KifuPanel(props: KifuPanelProps) {
  return props.kifu ? <KifuView {...props} kifu={props.kifu} /> : <KifuImport onLoad={props.onLoad} onLoadFile={props.onLoadFile} />;
}

function KifuImport({ onLoad, onLoadFile }: Pick<KifuPanelProps, 'onLoad' | 'onLoadFile'>) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        value={text}
        aria-label="棋譜（KIF 形式）"
        placeholder="KIF 形式の棋譜を貼り付け"
        className="min-h-40 font-mono text-xs"
        onChange={(e) => {
          setText(e.target.value);
          setError(undefined);
        }}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <input
          ref={fileRef}
          type="file"
          accept=".kif,.kifu,.txt"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) setError(await onLoadFile(file));
          }}
        />
        <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
          <FileUp aria-hidden="true" />
          ファイル
        </Button>
        <Button size="sm" disabled={!text.trim()} onClick={() => setError(onLoad(text))}>
          取り込み
        </Button>
      </div>
    </div>
  );
}

const chipClass = 'rounded-full px-1.5 text-[10px] leading-4';

function KifuView({
  kifu,
  currentPly,
  moveStates,
  deviationPly,
  addBlockedReason,
  analysis,
  disabled,
  onSelectPly,
  onAddToTree,
  onClose,
}: KifuPanelProps & { kifu: Kifu }) {
  const currentRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const item = currentRef.current;
    const list = item?.parentElement;
    if (!item || !list) return;
    // scrollIntoView はページごとスクロールし、スマホでは盤面が画面外に出る
    const itemRect = item.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    if (itemRect.top < listRect.top) list.scrollTop -= listRect.top - itemRect.top;
    else if (itemRect.bottom > listRect.bottom) list.scrollTop += itemRect.bottom - listRect.bottom;
  }, [currentPly]);

  const labels = kifu.moves.map((m) => m.label);
  const players = [kifu.sentePlayer && `▲${kifu.sentePlayer}`, kifu.gotePlayer && `△${kifu.gotePlayer}`].filter(Boolean).join(' ');
  const hasScores = analysis.scores.some((s) => s !== undefined);
  const canAdd = currentPly !== null && currentPly > 0 && !addBlockedReason;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-xs text-brand-secondary-text">
          {players && <span className="mr-2 font-bold text-brand-text">{players}</span>}
          {kifu.moves.length}手
        </span>
        <div className="flex flex-none items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={disabled || !canAdd}
            title={addBlockedReason ?? '開始局面から表示中の局面までの手を、未保存の手として追加'}
            onClick={onAddToTree}
          >
            <ListPlus aria-hidden="true" />
            ここまで追加
          </Button>
          {analysis.isAvailable &&
            (analysis.isRunning ? (
              <Button variant="outline" size="sm" onClick={analysis.onStop}>
                <Square aria-hidden="true" />
                停止
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={analysis.onStart}>
                <Play aria-hidden="true" />
                全体解析
              </Button>
            ))}
          <Button variant="ghost" size="sm" aria-label="棋譜を閉じる" onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
        </div>
      </div>
      {addBlockedReason && <p className="text-xs text-brand-secondary-text">{addBlockedReason}</p>}
      {analysis.hasError && <p className="text-xs text-red-600">解析に失敗しました。</p>}
      {(hasScores || analysis.isRunning) && (
        <div className="flex flex-col gap-1">
          {analysis.isRunning && (
            <span className="flex items-center gap-1.5 text-xs text-brand-secondary-text">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              解析中 {analysis.scores.filter((s) => s !== undefined).length} / {kifu.moves.length + 1}
            </span>
          )}
          <EvalGraph
            scores={analysis.scores}
            qualities={analysis.qualities}
            labels={labels}
            currentPly={currentPly ?? -1}
            onSelect={onSelectPly}
          />
        </div>
      )}
      <ol aria-label="棋譜" className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1">
        {[null, ...kifu.moves].map((move, ply) => {
          const isCurrent = ply === currentPly;
          const state = ply === 0 ? undefined : moveStates[ply - 1];
          const quality = ply === 0 ? undefined : analysis.qualities[ply - 1];
          return (
            <li key={ply} ref={isCurrent ? currentRef : undefined}>
              <button
                type="button"
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'grid min-h-8 w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1 text-left text-sm hover:bg-brand-primary-light',
                  isCurrent && 'bg-orange-50 font-bold',
                )}
                onClick={() => onSelectPly(ply)}
              >
                <span className="text-right text-xs tabular-nums text-brand-secondary-text">{ply}</span>
                <span className="truncate text-brand-text">{move ? move.label : '開始局面'}</span>
                <span className="flex items-center gap-1">
                  {ply === deviationPly && <span className={`${chipClass} bg-orange-100 text-orange-800`}>離脱</span>}
                  {state === 'saved' && <span className={`${chipClass} bg-brand-primary-light text-brand-primary-dark`}>定跡</span>}
                  {state === 'draft' && <span className={`${chipClass} border border-dashed border-brand-border text-brand-secondary-text`}>未保存</span>}
                  {quality && (
                    <span className={`${chipClass} font-bold ${quality === 'blunder' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>
                      {QUALITY_LABEL[quality]}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
