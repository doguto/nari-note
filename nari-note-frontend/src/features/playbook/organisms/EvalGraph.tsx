'use client';

import { useState } from 'react';
import { type MoveQuality, winRate } from '../hooks/useKifuAnalysis';
import { formatScore } from '../utils/score';

interface EvalGraphProps {
  // 局面ごとの先手から見た評価値。0 番目は開始局面
  scores: (number | undefined)[];
  qualities: (MoveQuality | undefined)[];
  labels: string[];
  currentPly: number;
  onSelect: (ply: number) => void;
}

const WIDTH = 600;
const HEIGHT = 120;
const PAD_Y = 6;

export const QUALITY_LABEL: Record<MoveQuality, string> = { blunder: '悪手', dubious: '疑問手' };

// 縦軸は先手の勝率。評価値のままだと詰みの値で棒が振り切れる。50% から上が先手、下が後手の優勢
export function EvalGraph({ scores, qualities, labels, currentPly, onSelect }: EvalGraphProps) {
  const [hover, setHover] = useState<number | null>(null);
  const lastPly = labels.length;
  const slot = WIDTH / (lastPly + 1);
  const gap = Math.min(1, slot * 0.2);
  const middle = HEIGHT / 2;
  const y = (score: number) => PAD_Y + (1 - winRate(score)) * (HEIGHT - PAD_Y * 2);
  const center = (ply: number) => (ply + 0.5) * slot;

  const plyAt = (clientX: number, rect: DOMRect) =>
    Math.max(0, Math.min(lastPly, Math.floor(((clientX - rect.left) / rect.width) * (lastPly + 1))));
  const hoverScore = hover !== null ? scores[hover] : undefined;
  const hoverQuality = hover !== null && hover > 0 ? qualities[hover - 1] : undefined;

  const barClass = (ply: number) => {
    const quality = ply > 0 ? qualities[ply - 1] : undefined;
    if (quality === 'blunder') return 'fill-red-600';
    if (quality === 'dubious') return 'fill-amber-500';
    if (ply === currentPly || ply === hover) return 'fill-brand-primary-dark';
    return 'fill-brand-secondary-text';
  };

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="評価値グラフ"
        className="h-28 w-full cursor-pointer touch-none rounded-md bg-brand-bg-gradient-to/40"
        onPointerMove={(e) => setHover(plyAt(e.clientX, e.currentTarget.getBoundingClientRect()))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => onSelect(plyAt(e.clientX, e.currentTarget.getBoundingClientRect()))}
      >
        {currentPly >= 0 && (
          <rect x={currentPly * slot} y={0} width={slot} height={HEIGHT} className="fill-orange-100" />
        )}
        {scores.map((score, ply) => {
          if (score === undefined) return null;
          const top = Math.min(y(score), middle);
          // 互角でも手が分かるよう、最低限の高さを持たせる
          const height = Math.max(Math.abs(y(score) - middle), 1);
          return (
            <rect
              key={ply}
              x={ply * slot + gap / 2}
              y={top}
              width={slot - gap}
              height={height}
              className={barClass(ply)}
            />
          );
        })}
        <line x1={0} x2={WIDTH} y1={middle} y2={middle} className="stroke-brand-border" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute -top-1 z-10 whitespace-nowrap rounded-md border border-brand-border bg-white px-2 py-1 text-xs text-brand-text shadow-sm"
          style={{ left: `${(center(hover) / WIDTH) * 100}%`, transform: `translate(${hover > lastPly / 2 ? '-100%' : '0'}, -100%)` }}
        >
          <span className="font-bold">{hover === 0 ? '開始局面' : `${hover}手目 ${labels[hover - 1]}`}</span>
          <span className="ml-2 tabular-nums">{hoverScore !== undefined ? formatScore(hoverScore) : '未解析'}</span>
          {hoverQuality && <span className="ml-2 font-bold text-red-700">{QUALITY_LABEL[hoverQuality]}</span>}
        </div>
      )}
    </div>
  );
}
