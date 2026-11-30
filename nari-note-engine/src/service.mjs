import { existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Engine } from './usi.mjs';

const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));
// Lambda の zip では engine/ がこのファイルと同じ階層に、リポジトリでは src/ の隣にある
const ENGINE_DIR = existsSync(path.join(SRC_DIR, 'engine')) ? path.join(SRC_DIR, 'engine') : path.join(SRC_DIR, '..', 'engine');
export const MAX_ANALYZE_MS = 30_000;
const MAX_LINE_COUNT = 10;
export const ENGINES = ['tsuyouraou-mini', 'tsuyouraou-micro'];
const ENGINE_OPTIONS = { USI_Hash: '64' };
// つようら王の作者が示す FV_SCALE の最適値
const EVAL_OPTIONS = { FV_SCALE: '24' };

export class RequestError extends Error {}

function engineCommand(name) {
  const directory = path.join(ENGINE_DIR, name);
  const candidates = [
    path.join(directory, 'YaneuraOu-by-gcc'),
    ...(existsSync(directory) ? readdirSync(directory).filter((f) => f.endsWith('.exe')).sort().map((f) => path.join(directory, f)) : []),
  ];
  const found = candidates.find((p) => existsSync(p) && statSync(p).isFile());
  if (found) return [found, { ...ENGINE_OPTIONS, ...EVAL_OPTIONS }];
  // 評価関数を埋め込んだエンジンなどで手元の動作だけ確かめるときは、どのエンジンを選んでもこれを使う
  if (process.env.ENGINE_PATH) return [process.env.ENGINE_PATH, ENGINE_OPTIONS];
  throw new Error(`engine/${name}/ にエンジンの実行ファイルを置くか、ENGINE_PATH を指定してください`);
}

export function parseRequest(body) {
  const { engine, sfen, line_count: lineCount } = body ?? {};
  if (!ENGINES.includes(engine)) throw new RequestError(`未対応のエンジンです: ${engine}`);
  if (!Number.isInteger(lineCount) || lineCount < 1 || lineCount > MAX_LINE_COUNT) {
    throw new RequestError(`候補数は 1 から ${MAX_LINE_COUNT} で指定してください: ${lineCount}`);
  }
  const parts = typeof sfen === 'string' ? sfen.trim().split(/\s+/) : [];
  if (parts.length < 3) throw new RequestError(`局面の形式が正しくありません: ${sfen}`);
  return { engine, sfen: [...parts.slice(0, 3), '1'].join(' '), lineCount };
}

// エンジンのプロセスを使い回し、評価関数の読み込みを省く。同じプロセスへの新しい解析は、実行中の解析を止めてから始める
export class EngineSlot {
  constructor(name) {
    this.name = name;
    this.engine = null;
    this.current = null;
    this.tail = Promise.resolve();
  }

  async analyze(sfen, lineCount, { deadline, signal, onUpdate }) {
    this.current?.abort();
    const controller = new AbortController();
    this.current = controller;
    const previous = this.tail;
    let release;
    this.tail = new Promise((resolve) => (release = resolve));
    try {
      await previous;
      const merged = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
      if (merged.aborted) return;
      this.engine ??= await Engine.start(...engineCommand(this.name));
      await this.engine.analyze(sfen, lineCount, { deadline, signal: merged, onUpdate });
    } catch (error) {
      // 応答が途中で途切れたエンジンは状態が分からないので、次の解析で起動し直す
      this.engine?.close();
      this.engine = null;
      throw error;
    } finally {
      if (this.current === controller) this.current = null;
      release();
    }
  }
}

export function createSlots() {
  return new Map(ENGINES.map((name) => [name, new EngineSlot(name)]));
}

export async function analyze(slots, request, { deadline = Infinity, signal, onUpdate }) {
  const slot = slots.get(request.engine);
  await slot.analyze(request.sfen, request.lineCount, {
    deadline: Math.min(Date.now() + MAX_ANALYZE_MS, deadline),
    signal,
    onUpdate,
  });
}
