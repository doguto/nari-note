'use client';

import type { ReactNode } from 'react';
import { Check, ChevronDown, Loader2, Plus, Zap } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { EngineLine } from '../hooks/usePlaybookAnalysis';
import {
  ANALYSIS_DURATIONS,
  ANALYSIS_ENGINES,
  ANALYSIS_LINE_COUNTS,
  type AnalysisDuration,
  type AnalysisEngineId,
  type AnalysisLineCount,
  analysisDurationLabel,
  isAnalysisEngineId,
  parseAnalysisDuration,
  parseAnalysisLineCount,
} from '../utils/analysisEngine';
import { formatScore } from '../utils/score';

interface EngineLinesPanelProps {
  isLoading: boolean;
  isAnalyzing: boolean;
  isAvailable: boolean;
  hasError: boolean;
  depth: number;
  lines: EngineLine[];
  engine: AnalysisEngineId;
  onEngineChange: (engine: AnalysisEngineId) => void;
  lineCount: AnalysisLineCount;
  onLineCountChange: (lineCount: AnalysisLineCount) => void;
  duration: AnalysisDuration;
  onDurationChange: (duration: AnalysisDuration) => void;
  registeredUsis: string[];
  // 棋譜の全体解析にエンジンを譲っている
  isPaused?: boolean;
  disabled?: boolean;
  onPlay: (usi: string) => void;
}

const engineOptions = ANALYSIS_ENGINES.map((e) => ({ value: e.id, label: e.label, description: e.description }));
const lineCountOptions = ANALYSIS_LINE_COUNTS.map((n) => ({ value: String(n), label: `${n}件` }));
const durationOptions = ANALYSIS_DURATIONS.map((n) => ({ value: String(n), label: analysisDurationLabel(n) }));

export function EngineLinesPanel({
  engine,
  onEngineChange,
  lineCount,
  onLineCountChange,
  duration,
  onDurationChange,
  isAnalyzing,
  depth,
  ...rest
}: EngineLinesPanelProps) {
  const unavailable = !rest.isLoading && !rest.hasError && !rest.isAvailable;
  const current = ANALYSIS_ENGINES.find((e) => e.id === engine) ?? ANALYSIS_ENGINES[0];
  return (
    <div className="flex flex-col gap-3">
      {!unavailable && (
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs text-brand-secondary-text">
            候補手
            {depth > 0 && <span className="tabular-nums">深さ {depth}</span>}
            {isAnalyzing && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-label="解析中" />}
          </span>
          <div className="flex items-center gap-1.5">
            <SettingMenu
              ariaLabel={`解析時間: ${analysisDurationLabel(duration)}`}
              triggerLabel={analysisDurationLabel(duration)}
              value={String(duration)}
              options={durationOptions}
              className="w-28"
              onChange={(v) => {
                const next = parseAnalysisDuration(v);
                if (next !== null) onDurationChange(next);
              }}
            />
            <SettingMenu
              ariaLabel={`候補数: ${lineCount}件`}
              triggerLabel={`${lineCount}件`}
              value={String(lineCount)}
              options={lineCountOptions}
              className="w-28"
              onChange={(v) => {
                const next = parseAnalysisLineCount(v);
                if (next !== null) onLineCountChange(next);
              }}
            />
            <SettingMenu
              ariaLabel={`解析AI: ${current.label}`}
              triggerLabel={current.shortLabel}
              icon={<Zap className="h-3.5 w-3.5 text-brand-primary-dark" aria-hidden="true" />}
              value={engine}
              options={engineOptions}
              className="w-48"
              onChange={(v) => isAnalysisEngineId(v) && onEngineChange(v)}
            />
          </div>
        </div>
      )}
      <EngineLines {...rest} />
    </div>
  );
}

interface SettingMenuProps {
  ariaLabel: string;
  triggerLabel: string;
  icon?: ReactNode;
  value: string;
  options: { value: string; label: string; description?: string }[];
  className: string;
  onChange: (value: string) => void;
}

function SettingMenu({ ariaLabel, triggerLabel, icon, value, options, className, onChange }: SettingMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          className="flex h-8 items-center gap-1 rounded-full border border-brand-border bg-white px-2.5 text-xs font-bold text-brand-text hover:bg-brand-primary-light"
        >
          {icon}
          {triggerLabel}
          <ChevronDown className="h-3.5 w-3.5 text-brand-secondary-text" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={`${className} border-brand-border bg-white`}>
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((o) => (
            <DropdownMenuRadioItem
              key={o.value}
              value={o.value}
              className="min-h-9 gap-2 text-xs text-brand-text focus:bg-brand-primary-light data-[state=checked]:bg-brand-primary-light"
            >
              <span className="flex-1 font-bold">{o.label}</span>
              {o.description && <span className="text-[11px] text-brand-secondary-text">{o.description}</span>}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function EngineLines({
  isLoading,
  isAvailable,
  isPaused,
  hasError,
  lines,
  registeredUsis,
  disabled,
  onPlay,
}: Omit<
  EngineLinesPanelProps,
  'engine' | 'onEngineChange' | 'lineCount' | 'onLineCountChange' | 'duration' | 'onDurationChange' | 'isAnalyzing' | 'depth'
>) {
  if (isPaused) return <p className="text-sm text-brand-secondary-text">棋譜の全体解析中は止まります。</p>;
  if (hasError && lines.length === 0) return <p className="text-sm text-red-600">解析に失敗しました。時間をおいて開き直してください。</p>;
  if (isLoading) return <p className="text-sm text-brand-secondary-text">解析中...</p>;
  if (!isAvailable) return <p className="text-sm text-brand-secondary-text">この環境ではAIを使えません。</p>;
  if (lines.length === 0) return <p className="text-sm text-brand-secondary-text">終局しています。</p>;

  return (
    <ul aria-label="AI候補手" className="flex flex-col">
      {lines.map((l, i) => {
        const registered = registeredUsis.includes(l.usi);
        return (
          <li key={l.usi} className="border-t border-brand-border/40 first:border-t-0">
            <button
              type="button"
              disabled={disabled}
              title={registered ? '移動' : '記録'}
              className="grid min-h-12 w-full grid-cols-[1.25rem_minmax(0,1fr)_3.5rem_2rem] items-center gap-2 rounded-md px-1 text-left hover:bg-brand-primary-light disabled:opacity-50"
              onClick={() => onPlay(l.usi)}
            >
              <span className="text-xs tabular-nums text-brand-secondary-text">{i + 1}</span>
              <span className="flex min-w-0 flex-col">
                <span className="text-[15px] font-bold text-brand-text">{l.label}</span>
                <span className="truncate text-xs text-brand-secondary-text">{l.pv.slice(1).join(' ')}</span>
              </span>
              <span className="text-right text-sm font-bold tabular-nums text-brand-text">{formatScore(l.score)}</span>
              <span className="flex justify-center">
                {registered ? (
                  <Check className="h-4 w-4 text-brand-primary-dark" aria-label="登録済み" />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-md border border-brand-border text-brand-text">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
