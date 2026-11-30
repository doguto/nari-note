import { spawn } from 'node:child_process';
import path from 'node:path';
import { createInterface } from 'node:readline';

export const MATE_SCORE = 32000;

function parseScore(tokens, i) {
  const kind = tokens[i + 1];
  const value = tokens[i + 2];
  if (kind === 'cp') return Number.parseInt(value, 10);
  if (value === '+' || value === '-') return value === '+' ? MATE_SCORE : -MATE_SCORE;
  const n = Number.parseInt(value, 10);
  return (MATE_SCORE - Math.abs(n)) * (n > 0 || value.startsWith('+') ? 1 : -1);
}

export function parseInfo(raw) {
  const tokens = raw.trim().split(/\s+/);
  if (tokens[0] !== 'info' || !tokens.includes('pv') || !tokens.includes('score')) return null;
  if (tokens.includes('lowerbound') || tokens.includes('upperbound')) return null;
  const at = (name) => tokens.indexOf(name);
  const pv = tokens.slice(at('pv') + 1);
  return {
    multipv: at('multipv') >= 0 ? Number.parseInt(tokens[at('multipv') + 1], 10) : 1,
    depth: at('depth') >= 0 ? Number.parseInt(tokens[at('depth') + 1], 10) : 0,
    score: parseScore(tokens, at('score')),
    pv,
  };
}

// MultiPV の各行は反復の途中でも出力され、まだ読んでいない順位は前の反復の深さのまま出るので、全行の深さがそろった組だけを結果にする
export class PvCollector {
  constructor(width) {
    this.width = width;
    this.block = null;
  }

  push(info) {
    // 1 位の行が bound 付きで読み飛ばされると次の反復が 2 位から始まるので、同じ順位が再び来たら新しい組にする
    if (!this.block || info.multipv === 1 || this.block.has(info.multipv)) this.block = new Map();
    this.block.set(info.multipv, info);
    if (this.block.size < this.width) return null;
    const lines = [...this.block.keys()].sort((a, b) => a - b).map((k) => this.block.get(k));
    if (new Set(lines.map((l) => l.depth)).size !== 1) return null;
    return {
      depth: lines[0].depth,
      lines: lines.map((l) => ({ usi: l.pv[0], score: l.score, pv: l.pv })),
    };
  }
}

export class Engine {
  static async start(file, options) {
    const engine = new Engine(file);
    engine.send('usi');
    await engine.readUntil('usiok');
    // 深さごとの結果を決定的にするため、スレッドは 1 に固定する
    const merged = {
      Threads: '1',
      USI_Ponder: 'false',
      USI_OwnBook: 'false',
      BookFile: 'no_book',
      PvInterval: '0',
      ConsiderationMode: 'true',
      ...options,
    };
    for (const [k, v] of Object.entries(merged)) engine.send(`setoption name ${k} value ${v}`);
    await engine.ready();
    return engine;
  }

  constructor(file) {
    this.proc = spawn(file, [], { cwd: path.dirname(file), stdio: ['pipe', 'pipe', 'inherit'] });
    // 起動の失敗や終了後の書き込みは readLine の終了で検知する
    this.proc.on('error', () => {});
    this.proc.stdin.on('error', () => {});
    this.lines = createInterface({ input: this.proc.stdout })[Symbol.asyncIterator]();
    this.multipv = null;
  }

  send(cmd) {
    this.proc.stdin.write(`${cmd}\n`);
  }

  async readLine() {
    const { value, done } = await this.lines.next();
    if (done) throw new Error('エンジンが終了しました');
    return value.trim();
  }

  async readUntil(prefix, onLine) {
    for (;;) {
      const line = await this.readLine();
      if (line.startsWith(prefix)) return line;
      onLine?.(line);
    }
  }

  async ready() {
    this.send('isready');
    await this.readUntil('readyok');
  }

  async newPosition(sfen, multipv) {
    if (this.multipv !== multipv) {
      this.send(`setoption name MultiPV value ${multipv}`);
      this.multipv = multipv;
    }
    this.send('usinewgame');
    await this.ready();
    this.send(`position sfen ${sfen}`);
  }

  // 局面ごとに置換表を消してから読み、決められた時刻か signal で止めるまで、深さがそろうたびに onUpdate を呼ぶ
  async analyze(sfen, multipv, { deadline, signal, onUpdate }) {
    await this.newPosition(sfen, multipv);

    // go infinite は終局した局面でも stop が来るまで何も返さないので、先に浅く読んで終局かどうかと候補の数を確かめる
    const first = new Map();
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
    const emit = (result) => {
      if (!result || result.depth <= lastDepth) return;
      lastDepth = result.depth;
      onUpdate(result);
    };
    for (const info of first.values()) emit(collector.push(info));
    if (signal?.aborted || Date.now() >= deadline) return;

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      this.send('stop');
    };
    const timer = setTimeout(stop, Math.max(0, deadline - Date.now()));
    signal?.addEventListener('abort', stop, { once: true });
    try {
      this.send('go infinite');
      await this.readUntil('bestmove', (line) => {
        const info = parseInfo(line);
        if (info && !stopped) emit(collector.push(info));
      });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    }
  }

  close() {
    try {
      this.send('quit');
    } catch {}
    const killer = setTimeout(() => this.proc.kill(), 5000);
    this.proc.once('exit', () => clearTimeout(killer));
  }
}
