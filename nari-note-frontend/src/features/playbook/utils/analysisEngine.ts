// id は nari-note-engine/scripts/build-wasm.sh の ENGINES の名前と同じにする（配信元のディレクトリ名になる）
export const ANALYSIS_ENGINES = [
  { id: 'tsuyouraou-mini', label: 'つようら王11mini', shortLabel: '11mini', description: '強い' },
  { id: 'tsuyouraou-micro', label: 'つようら王11micro', shortLabel: '11micro', description: '軽い' },
] as const;

export type AnalysisEngineId = (typeof ANALYSIS_ENGINES)[number]['id'];

export const DEFAULT_ANALYSIS_ENGINE: AnalysisEngineId = 'tsuyouraou-mini';

export function isAnalysisEngineId(value: string | null): value is AnalysisEngineId {
  return ANALYSIS_ENGINES.some((e) => e.id === value);
}

export const ANALYSIS_LINE_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export type AnalysisLineCount = (typeof ANALYSIS_LINE_COUNTS)[number];

export const DEFAULT_ANALYSIS_LINE_COUNT: AnalysisLineCount = 3;

export function parseAnalysisLineCount(value: string | null): AnalysisLineCount | null {
  return ANALYSIS_LINE_COUNTS.find((n) => String(n) === value) ?? null;
}

// 秒。0 は止めるまで読み続ける
export const ANALYSIS_DURATIONS = [5, 10, 30, 60, 0] as const;

export type AnalysisDuration = (typeof ANALYSIS_DURATIONS)[number];

export const DEFAULT_ANALYSIS_DURATION: AnalysisDuration = 10;

export function parseAnalysisDuration(value: string | null): AnalysisDuration | null {
  return ANALYSIS_DURATIONS.find((n) => String(n) === value) ?? null;
}

export function analysisDurationLabel(duration: AnalysisDuration): string {
  return duration === 0 ? '無制限' : `${duration}秒`;
}
