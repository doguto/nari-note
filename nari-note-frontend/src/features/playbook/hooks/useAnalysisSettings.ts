'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  type AnalysisDuration,
  type AnalysisEngineId,
  type AnalysisLineCount,
  DEFAULT_ANALYSIS_DURATION,
  DEFAULT_ANALYSIS_ENGINE,
  DEFAULT_ANALYSIS_LINE_COUNT,
  isAnalysisEngineId,
  parseAnalysisDuration,
  parseAnalysisLineCount,
} from '../utils/analysisEngine';

// 研究盤を開き直しても同じ設定で解析できるよう、選んだ値をブラウザに覚えておく
function createStoredSetting<T extends string | number>(key: string, parse: (stored: string | null) => T | null, fallback: T) {
  const listeners = new Set<() => void>();
  // localStorage を使えない環境でも、開いている間は切り替えられるようにする
  let selected: T | null = null;

  function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener('storage', listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', listener);
    };
  }

  function read(): T {
    try {
      const stored = parse(window.localStorage.getItem(key));
      if (stored !== null) return stored;
    } catch {}
    return selected ?? fallback;
  }

  return function useStoredSetting(): [T, (next: T) => void] {
    const value = useSyncExternalStore(subscribe, read, () => fallback);

    const setValue = useCallback((next: T) => {
      selected = next;
      try {
        window.localStorage.setItem(key, String(next));
      } catch {}
      listeners.forEach((l) => l());
    }, []);

    return [value, setValue];
  };
}

export const useAnalysisEngine = createStoredSetting<AnalysisEngineId>(
  'nari-note:analysis-engine',
  (stored) => (isAnalysisEngineId(stored) ? stored : null),
  DEFAULT_ANALYSIS_ENGINE,
);

export const useAnalysisLineCount = createStoredSetting<AnalysisLineCount>(
  'nari-note:analysis-line-count',
  parseAnalysisLineCount,
  DEFAULT_ANALYSIS_LINE_COUNT,
);

export const useAnalysisDuration = createStoredSetting<AnalysisDuration>(
  'nari-note:analysis-duration',
  parseAnalysisDuration,
  DEFAULT_ANALYSIS_DURATION,
);
