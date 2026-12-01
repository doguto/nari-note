'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { canRunEngine } from '../engine/engineAssets';
import type { UsiResult } from '../engine/usi';
import { analyzeWithEngine } from '../engine/yaneuraouEngine';
import type { AnalysisDuration, AnalysisEngineId } from '../utils/analysisEngine';
import { isValidTurn, sequenceLabels } from '../utils/shogiRules';

const PV_LENGTH = 8;

export interface EngineLine {
  usi: string;
  label: string;
  // 先手から見た値
  score: number;
  // 記譜。先頭は label と同じ手
  pv: string[];
}

interface AnalysisResult {
  depth: number;
  lines: EngineLine[];
}

interface CachedAnalysis {
  result: AnalysisResult;
  isDone: boolean;
  duration: AnalysisDuration;
}

// 局面を行き来しても読み直さないよう、読み終えた結果と途中で止めた結果を覚えておく。古く使っていないものから捨てる
const cacheLimit = 200;
const cache = new Map<string, CachedAnalysis>();

function getCache(key: string): CachedAnalysis | undefined {
  const value = cache.get(key);
  if (value) {
    cache.delete(key);
    cache.set(key, value);
  }
  return value;
}

function setCache(key: string, value: CachedAnalysis) {
  cache.delete(key);
  cache.set(key, value);
  if (cache.size > cacheLimit) cache.delete(cache.keys().next().value!);
}

// 0 は止めるまで読む設定なので、どの長さよりも長い
const covers = (done: AnalysisDuration, wanted: AnalysisDuration) => done === 0 || (wanted !== 0 && done >= wanted);

function toResult(sfen: string, result: UsiResult): AnalysisResult {
  const sente = sfen.trim().split(/\s+/)[1] === 'b';
  return {
    depth: result.depth,
    lines: result.lines.map((l) => {
      const labels = sequenceLabels(sfen, l.pv.slice(0, PV_LENGTH));
      return { usi: l.usi, label: labels[0] ?? l.usi, score: sente ? l.score : -l.score, pv: labels };
    }),
  };
}

const subscribeNothing = () => () => {};

interface StreamState {
  key: string;
  result?: AnalysisResult;
  isDone: boolean;
  hasError: boolean;
}

export interface PlaybookAnalysis {
  isLoading: boolean;
  isAnalyzing: boolean;
  isAvailable: boolean;
  hasError: boolean;
  depth: number;
  lines: EngineLine[];
}

// ブラウザ内のエンジンで設定した時間まで読み、深くなるたびに結果を返す。局面や設定が変わったら読みかけの解析は止める
export function usePlaybookAnalysis(
  sfen: string | null,
  engine: AnalysisEngineId,
  lineCount: number,
  duration: AnalysisDuration,
): PlaybookAnalysis {
  const isAvailable = useSyncExternalStore(subscribeNothing, canRunEngine, () => false);
  // 手番の側が玉を取れる局面はエンジンが正しく読めないので解析しない
  const isInvalid = !!sfen && isAvailable && !isValidTurn(sfen);
  const target = sfen && isAvailable && !isInvalid ? sfen : null;
  const key = target ? JSON.stringify([target, engine, lineCount]) : null;
  const [state, setState] = useState<StreamState | null>(null);

  useEffect(() => {
    if (!key || !target) return;
    const cached = getCache(key);
    if (cached?.isDone && covers(cached.duration, duration)) return;
    const controller = new AbortController();
    let best = cached?.result;
    const update = (next: Partial<StreamState>) =>
      setState((prev) => ({ ...(prev?.key === key ? prev : { key, isDone: false, hasError: false }), ...next }));

    analyzeWithEngine(engine, target, lineCount, {
      deadline: duration === 0 ? Infinity : Date.now() + duration * 1000,
      signal: controller.signal,
      onUpdate: (raw) => {
        // 途中で止めた解析を読み直すときは、前より深くなるまで前の結果を出しておく
        if (best && raw.depth > 0 && raw.depth <= best.depth) return;
        const result = toResult(target, raw);
        best = result;
        setCache(key, { result, isDone: false, duration });
        update({ result });
      },
    })
      .then(() => {
        if (controller.signal.aborted) return;
        if (best) setCache(key, { result: best, isDone: true, duration });
        update({ isDone: true });
      })
      .catch(() => {
        if (!controller.signal.aborted) update({ hasError: true });
      });
    return () => controller.abort();
  }, [key, target, engine, lineCount, duration]);

  const current = state?.key === key ? state : undefined;
  const cached = key ? cache.get(key) : undefined;
  const result = current?.result ?? cached?.result;
  const hasError = isInvalid || (current?.hasError ?? false);
  const isDone = (cached?.isDone && covers(cached.duration, duration)) || current?.isDone;
  const isAnalyzing = !!key && !isDone && !hasError;
  return {
    isLoading: isAnalyzing && !result,
    isAnalyzing,
    isAvailable,
    hasError,
    depth: result?.depth ?? 0,
    lines: result?.lines ?? [],
  };
}
