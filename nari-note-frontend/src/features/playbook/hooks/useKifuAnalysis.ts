'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MATE_SCORE } from '../engine/usi';
import { analyzeWithEngine } from '../engine/yaneuraouEngine';
import type { AnalysisEngineId } from '../utils/analysisEngine';
import { type Kifu, positionAt } from '../utils/kifu';
import { isValidTurn } from '../utils/shogiRules';

// 1 局を数分で読み終えるよう、1 局面あたりの時間と候補数を絞る
const SECONDS_PER_POSITION = 1;
// 評価値から勝率への換算。Ponanza 以来よく使われる係数
const WIN_RATE_SCALE = 600;
// 指した側から見た勝率の下がり幅
const BLUNDER_DROP = 0.2;
const DUBIOUS_DROP = 0.1;

export type MoveQuality = 'blunder' | 'dubious';

export interface KifuAnalysis {
  // 局面ごとの先手から見た評価値。0 番目は開始局面
  scores: (number | undefined)[];
  // 手ごとの印。0 番目は 1 手目
  qualities: (MoveQuality | undefined)[];
  isRunning: boolean;
  hasError: boolean;
  start: () => void;
  stop: () => void;
}

interface AnalysisState {
  kifu: Kifu;
  engine: AnalysisEngineId;
  scores: (number | undefined)[];
  isRunning: boolean;
  hasError: boolean;
}

export function winRate(score: number): number {
  return 1 / (1 + Math.exp(-score / WIN_RATE_SCALE));
}

function qualityOf(before: number | undefined, after: number | undefined, isSenteMove: boolean): MoveQuality | undefined {
  if (before === undefined || after === undefined) return undefined;
  const drop = isSenteMove ? winRate(before) - winRate(after) : winRate(after) - winRate(before);
  if (drop >= BLUNDER_DROP) return 'blunder';
  if (drop >= DUBIOUS_DROP) return 'dubious';
  return undefined;
}

const isSenteToMove = (sfen: string) => sfen.split(' ')[1] === 'b';

// 棋譜の局面を先頭から順に短い時間ずつ読む。研究盤とエンジンを共有するので、読んでいる間は研究盤側の解析を止めてもらう
export function useKifuAnalysis(kifu: Kifu | null, engine: AnalysisEngineId): KifuAnalysis {
  const [state, setState] = useState<AnalysisState | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  // 棋譜かエンジンが変わったら、前の結果は使わない
  const current = state && state.kifu === kifu && state.engine === engine ? state : null;
  const currentRef = useRef(current);
  useEffect(() => {
    currentRef.current = current;
  });

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      controllerRef.current = null;
    },
    [kifu, engine],
  );

  const stop = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setState((prev) => (prev ? { ...prev, isRunning: false } : prev));
  }, []);

  const start = useCallback(() => {
    if (!kifu || controllerRef.current) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    // 止めてから読み直すときは、読み終えた局面を飛ばす
    let scores = [...(currentRef.current?.scores ?? [])];
    setState({ kifu, engine, scores, isRunning: true, hasError: false });

    const run = async () => {
      for (let ply = 0; ply <= kifu.moves.length; ply++) {
        if (controller.signal.aborted) return;
        if (scores[ply] !== undefined) continue;
        const sfen = positionAt(kifu, ply);
        if (!isValidTurn(sfen)) continue;
        let score: number | undefined;
        await analyzeWithEngine(engine, sfen, 1, {
          deadline: Date.now() + SECONDS_PER_POSITION * 1000,
          signal: controller.signal,
          onUpdate: (result) => {
            // 指せる手が無い局面は手番の側の負け
            const raw = result.lines[0]?.score ?? -MATE_SCORE;
            score = isSenteToMove(sfen) ? raw : -raw;
          },
        });
        if (controller.signal.aborted || score === undefined) return;
        scores = [...scores];
        scores[ply] = score;
        const next = scores;
        setState((prev) => (prev && prev.kifu === kifu && prev.engine === engine ? { ...prev, scores: next } : prev));
      }
    };

    const finish = (hasError: boolean) => {
      if (controllerRef.current !== controller) return;
      controllerRef.current = null;
      setState((prev) => (prev && prev.kifu === kifu && prev.engine === engine ? { ...prev, isRunning: false, hasError } : prev));
    };
    run().then(
      () => finish(false),
      () => finish(!controller.signal.aborted),
    );
  }, [kifu, engine]);

  const scores = useMemo(() => current?.scores ?? [], [current]);
  const qualities = useMemo(
    () => (kifu?.moves ?? []).map((_, i) => qualityOf(scores[i], scores[i + 1], isSenteToMove(positionAt(kifu!, i)))),
    [kifu, scores],
  );

  return { scores, qualities, isRunning: current?.isRunning ?? false, hasError: current?.hasError ?? false, start, stop };
}
