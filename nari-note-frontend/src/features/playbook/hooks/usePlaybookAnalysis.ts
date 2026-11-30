'use client';

import { useEffect, useState } from 'react';
import type { AnalyzePlaybookBoardResponse, EngineLineDto } from '@/lib/api/types';
import { postServerSentEvents } from '@/lib/serverSentEvents';

interface CachedAnalysis {
  response: AnalyzePlaybookBoardResponse;
  isDone: boolean;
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

interface StreamState {
  key: string;
  response?: AnalyzePlaybookBoardResponse;
  isDone: boolean;
  hasError: boolean;
}

export interface PlaybookAnalysis {
  isLoading: boolean;
  isAnalyzing: boolean;
  isAvailable: boolean;
  hasError: boolean;
  depth: number;
  lines: EngineLineDto[];
}

// エンジンは時間の上限まで読み、深くなるたびに結果が届く。局面や設定が変わったら読みかけの解析は止める
export function usePlaybookAnalysis(playbookId: string, sfen: string | null, engine: string, lineCount: number): PlaybookAnalysis {
  const key = sfen ? JSON.stringify([playbookId, sfen, engine, lineCount]) : null;
  const [state, setState] = useState<StreamState | null>(null);

  useEffect(() => {
    if (!key || !sfen || getCache(key)?.isDone) return;
    const controller = new AbortController();
    let best = cache.get(key)?.response;
    const update = (next: Partial<StreamState>) =>
      setState((prev) => ({ ...(prev?.key === key ? prev : { key, isDone: false, hasError: false }), ...next }));

    postServerSentEvents<AnalyzePlaybookBoardResponse>(
      `/api/playbooks/${playbookId}/analysis`,
      { sfen, engine, lineCount },
      {
        signal: controller.signal,
        onData: (response) => {
          // 途中で止めた解析を読み直すときは、前より深くなるまで前の結果を出しておく
          if (best?.isAvailable && response.isAvailable && response.depth <= best.depth) return;
          best = response;
          setCache(key, { response, isDone: false });
          update({ response });
        },
      },
    )
      .then(() => {
        if (best) setCache(key, { response: best, isDone: true });
        update({ isDone: true });
      })
      .catch(() => {
        if (!controller.signal.aborted) update({ hasError: true });
      });
    return () => controller.abort();
  }, [key, playbookId, sfen, engine, lineCount]);

  const current = state?.key === key ? state : undefined;
  const cached = key ? cache.get(key) : undefined;
  const response = current?.response ?? cached?.response;
  const hasError = current?.hasError ?? false;
  const isAnalyzing = !!key && !(cached?.isDone || current?.isDone) && !hasError;
  return {
    isLoading: isAnalyzing && !response,
    isAnalyzing,
    isAvailable: response?.isAvailable ?? false,
    hasError,
    depth: response?.depth ?? 0,
    lines: response?.lines ?? [],
  };
}
