import type { AnalysisEngineId } from '../utils/analysisEngine';

// nari-note-engine/scripts/build-wasm.sh が出力し、deploy-engine.sh が画像 CDN の engine/<版>/ に置いた版
export const ENGINE_VERSION = '20261201-c046f30';

// 手元でビルドした成果物を試すときは NEXT_PUBLIC_ENGINE_BASE_URL で配信元を差し替える
function engineBaseUrl(): string {
  const override = process.env.NEXT_PUBLIC_ENGINE_BASE_URL;
  if (override) return override.replace(/\/$/, '');
  return `https://${process.env.NEXT_PUBLIC_IMAGE_HOSTNAME ?? 'image.nari-note.com'}/engine/${ENGINE_VERSION}`;
}

export function engineAssetUrl(engine: AnalysisEngineId): string {
  return `${engineBaseUrl()}/${engine}`;
}

// 探索スレッドの Worker は SharedArrayBuffer を使うので、ページがクロスオリジン分離されている必要がある
export function canRunEngine(): boolean {
  return typeof window !== 'undefined' && window.crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined' && typeof WebAssembly === 'object';
}
