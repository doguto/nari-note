// id はバックエンドの AnalysisEngine と同じ値にする
export const ANALYSIS_ENGINES = [
  { id: 'tsuyouraou-mini', label: 'つようら王11mini', shortLabel: '11mini', description: '強い' },
  { id: 'tsuyouraou-micro', label: 'つようら王11micro', shortLabel: '11micro', description: '軽い' },
] as const;

export type AnalysisEngineId = (typeof ANALYSIS_ENGINES)[number]['id'];

export const DEFAULT_ANALYSIS_ENGINE: AnalysisEngineId = 'tsuyouraou-mini';

export function isAnalysisEngineId(value: string | null): value is AnalysisEngineId {
  return ANALYSIS_ENGINES.some((e) => e.id === value);
}

// バックエンドが受け付ける候補数は 1〜10
export const ANALYSIS_LINE_COUNTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export type AnalysisLineCount = (typeof ANALYSIS_LINE_COUNTS)[number];

export const DEFAULT_ANALYSIS_LINE_COUNT: AnalysisLineCount = 3;

export function parseAnalysisLineCount(value: string | null): AnalysisLineCount | null {
  return ANALYSIS_LINE_COUNTS.find((n) => String(n) === value) ?? null;
}
