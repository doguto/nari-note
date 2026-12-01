import type { AnalysisEngineId } from '../utils/analysisEngine';
import { engineAssetUrl } from './engineAssets';
import { parseInfo, PvCollector, type UsiInfo, type UsiResult } from './usi';

const EVAL_DIR = '/eval';
// 解析中も画面の操作が重くならないよう、コアを 1 つ残す
const MAX_THREADS = 4;

export interface AnalyzeOptions {
  // この時刻（ミリ秒）で読むのをやめる。Infinity なら signal で止めるまで読む
  deadline: number;
  signal: AbortSignal;
  onUpdate: (result: UsiResult) => void;
}

class UsiEngine {
  private readonly worker: Worker;
  private readonly lines: string[] = [];
  private waiting: ((line: string | Error) => void) | null = null;
  private failure: Error | null = null;
  private multipv: number | null = null;

  private constructor(baseUrl: string) {
    this.worker = new Worker('/engine/yaneuraou-host.js');
    this.worker.onmessage = (event: MessageEvent<{ type: string; line?: string; message?: string }>) => {
      const message = event.data;
      if (message.type === 'line') this.deliver(message.line!);
      else if (message.type === 'loaded') this.deliver('loaded');
      else if (message.type === 'error') this.fail(new Error(message.message));
    };
    this.worker.onerror = (event) => this.fail(new Error(event.message || 'Engine worker failed'));
    this.worker.postMessage({ type: 'load', baseUrl, evalDir: EVAL_DIR });
  }

  static async start(engine: AnalysisEngineId): Promise<UsiEngine> {
    const usi = new UsiEngine(engineAssetUrl(engine));
    try {
      await usi.readUntil('loaded');
      usi.send('usi');
      await usi.readUntil('usiok');
      const threads = Math.max(1, Math.min(MAX_THREADS, (navigator.hardwareConcurrency || 2) - 1));
      const options: Record<string, string> = {
        Threads: String(threads),
        USI_Hash: '64',
        USI_Ponder: 'false',
        USI_OwnBook: 'false',
        BookFile: 'no_book',
        PvInterval: '0',
        ConsiderationMode: 'true',
        // progress.bin は相対パスだと見つからないので、仮想ファイルシステムの絶対パスで指定する
        EvalDir: EVAL_DIR,
        // つようら王の作者が示す最適値
        FV_SCALE: '24',
      };
      for (const [k, v] of Object.entries(options)) usi.send(`setoption name ${k} value ${v}`);
      await usi.ready();
      return usi;
    } catch (error) {
      usi.close();
      throw error;
    }
  }

  private deliver(line: string) {
    if (this.waiting) {
      const resolve = this.waiting;
      this.waiting = null;
      resolve(line);
    } else {
      this.lines.push(line);
    }
  }

  private fail(error: Error) {
    this.failure = error;
    if (this.waiting) {
      const resolve = this.waiting;
      this.waiting = null;
      resolve(error);
    }
  }

  private send(command: string) {
    this.worker.postMessage({ type: 'command', command });
  }

  private async readLine(): Promise<string> {
    const queued = this.lines.shift();
    if (queued !== undefined) return queued.trim();
    if (this.failure) throw this.failure;
    const next = await new Promise<string | Error>((resolve) => (this.waiting = resolve));
    if (next instanceof Error) throw next;
    return next.trim();
  }

  private async readUntil(prefix: string, onLine?: (line: string) => void): Promise<string> {
    for (;;) {
      const line = await this.readLine();
      if (line.startsWith(prefix)) return line;
      onLine?.(line);
    }
  }

  private async ready() {
    this.send('isready');
    await this.readUntil('readyok');
  }

  private async newPosition(sfen: string, multipv: number) {
    if (this.multipv !== multipv) {
      this.send(`setoption name MultiPV value ${multipv}`);
      this.multipv = multipv;
    }
    this.send('usinewgame');
    await this.ready();
    this.send(`position sfen ${sfen}`);
  }

  // 局面ごとに置換表を消してから読み、決められた時刻か signal で止めるまで、深さがそろうたびに onUpdate を呼ぶ
  async analyze(sfen: string, multipv: number, { deadline, signal, onUpdate }: AnalyzeOptions) {
    await this.newPosition(sfen, multipv);

    // go infinite は終局した局面でも stop が来るまで何も返さないので、先に浅く読んで終局かどうかと候補の数を確かめる
    const first = new Map<number, UsiInfo>();
    this.send('go depth 1');
    const bestmove = (
      await this.readUntil('bestmove', (line) => {
        const info = parseInfo(line);
        if (info) first.set(info.multipv, info);
      })
    ).split(/\s+/)[1];
    if (bestmove === 'resign' || bestmove === 'win' || first.size === 0) {
      onUpdate({ depth: 0, lines: [] });
      return;
    }

    const collector = new PvCollector(first.size);
    let lastDepth = 0;
    const emit = (result: UsiResult | null) => {
      if (!result || result.depth <= lastDepth) return;
      lastDepth = result.depth;
      onUpdate(result);
    };
    for (const info of first.values()) emit(collector.push(info));
    if (signal.aborted || Date.now() >= deadline) return;

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      this.send('stop');
    };
    const timer = Number.isFinite(deadline) ? setTimeout(stop, Math.max(0, deadline - Date.now())) : undefined;
    signal.addEventListener('abort', stop, { once: true });
    try {
      this.send('go infinite');
      await this.readUntil('bestmove', (line) => {
        const info = parseInfo(line);
        if (info && !stopped) emit(collector.push(info));
      });
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
    }
  }

  close() {
    this.worker.terminate();
    this.fail(new Error('Engine closed'));
  }
}

// 研究盤ではエンジンを 1 つだけ動かし、新しい解析は実行中の解析を止めてから始める。別のエンジンを選んだら作り直す
class EngineSlot {
  private engine: UsiEngine | null = null;
  private engineId: AnalysisEngineId | null = null;
  private current: AbortController | null = null;
  private tail: Promise<void> = Promise.resolve();

  async analyze(engineId: AnalysisEngineId, sfen: string, multipv: number, options: AnalyzeOptions) {
    this.current?.abort();
    const controller = new AbortController();
    this.current = controller;
    const previous = this.tail;
    let release!: () => void;
    this.tail = new Promise((resolve) => (release = resolve));
    try {
      await previous;
      const signal = AbortSignal.any([options.signal, controller.signal]);
      if (signal.aborted) return;
      if (this.engineId !== engineId) {
        this.engine?.close();
        this.engine = null;
        this.engineId = engineId;
      }
      this.engine ??= await UsiEngine.start(engineId);
      await this.engine.analyze(sfen, multipv, { ...options, signal });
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

const slot = new EngineSlot();

export function analyzeWithEngine(engineId: AnalysisEngineId, sfen: string, multipv: number, options: AnalyzeOptions) {
  return slot.analyze(engineId, sfen, multipv, options);
}
