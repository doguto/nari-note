export const MATE_SCORE = 32000;

export interface UsiInfo {
  multipv: number;
  depth: number;
  // 手番の側から見た値
  score: number;
  pv: string[];
}

export interface UsiResult {
  depth: number;
  lines: { usi: string; score: number; pv: string[] }[];
}

function parseScore(tokens: string[], i: number): number {
  const kind = tokens[i + 1];
  const value = tokens[i + 2];
  if (kind === 'cp') return Number.parseInt(value, 10);
  if (value === '+' || value === '-') return value === '+' ? MATE_SCORE : -MATE_SCORE;
  const n = Number.parseInt(value, 10);
  return (MATE_SCORE - Math.abs(n)) * (n > 0 || value.startsWith('+') ? 1 : -1);
}

export function parseInfo(raw: string): UsiInfo | null {
  const tokens = raw.trim().split(/\s+/);
  if (tokens[0] !== 'info' || !tokens.includes('pv') || !tokens.includes('score')) return null;
  if (tokens.includes('lowerbound') || tokens.includes('upperbound')) return null;
  const at = (name: string) => tokens.indexOf(name);
  return {
    multipv: at('multipv') >= 0 ? Number.parseInt(tokens[at('multipv') + 1], 10) : 1,
    depth: at('depth') >= 0 ? Number.parseInt(tokens[at('depth') + 1], 10) : 0,
    score: parseScore(tokens, at('score')),
    pv: tokens.slice(at('pv') + 1),
  };
}

// MultiPV の各行は反復の途中でも出力され、まだ読んでいない順位は前の反復の深さのまま出るので、全行の深さがそろった組だけを結果にする
export class PvCollector {
  private block: Map<number, UsiInfo> | null = null;

  constructor(private readonly width: number) {}

  push(info: UsiInfo): UsiResult | null {
    // 1 位の行が bound 付きで読み飛ばされると次の反復が 2 位から始まるので、同じ順位が再び来たら新しい組にする
    if (!this.block || info.multipv === 1 || this.block.has(info.multipv)) this.block = new Map();
    this.block.set(info.multipv, info);
    if (this.block.size < this.width) return null;
    const lines = [...this.block.keys()].sort((a, b) => a - b).map((k) => this.block!.get(k)!);
    if (new Set(lines.map((l) => l.depth)).size !== 1) return null;
    return {
      depth: lines[0].depth,
      lines: lines.map((l) => ({ usi: l.pv[0], score: l.score, pv: l.pv })),
    };
  }
}
