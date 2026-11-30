import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MATE_SCORE, parseInfo, PvCollector } from '../src/usi.mjs';

const info = (multipv, depth, score, ...pv) => parseInfo(`info depth ${depth} seldepth ${depth} score ${score} multipv ${multipv} nodes 100 pv ${pv.join(' ')}`);

test('評価値と読み筋を読み取る', () => {
  assert.deepEqual(info(2, 5, 'cp -40', '3c3d', '7g7f'), { multipv: 2, depth: 5, score: -40, pv: ['3c3d', '7g7f'] });
});

test('詰みの評価値は手数が短いほど大きい', () => {
  assert.equal(info(1, 9, 'mate 3', '2b3c').score, MATE_SCORE - 3);
  assert.equal(info(1, 9, 'mate -4', '2b3c').score, -(MATE_SCORE - 4));
  assert.equal(info(1, 9, 'mate +', '2b3c').score, MATE_SCORE);
});

test('bound 付きの行と読み筋の無い行は読み飛ばす', () => {
  assert.equal(parseInfo('info depth 5 score cp 30 lowerbound multipv 1 pv 7g7f'), null);
  assert.equal(parseInfo('info depth 0 score mate -1'), null);
  assert.equal(parseInfo('info string loading eval'), null);
});

test('候補の数に満たない組は返さない', () => {
  const collector = new PvCollector(3);
  collector.push(info(1, 4, 'cp 10', '7g7f'));
  assert.equal(collector.push(info(2, 4, 'cp 5', '2g2f')), null);
});

test('反復の途中で出た行は深さがそろうまで返さない', () => {
  const collector = new PvCollector(2);
  collector.push(info(1, 3, 'cp 10', '7g7f'));
  assert.deepEqual(collector.push(info(2, 3, 'cp 5', '2g2f')), {
    depth: 3,
    lines: [
      { usi: '7g7f', score: 10, pv: ['7g7f'] },
      { usi: '2g2f', score: 5, pv: ['2g2f'] },
    ],
  });
  assert.equal(collector.push(info(1, 4, 'cp 20', '2g2f')), null);
  assert.equal(collector.push(info(2, 3, 'cp 10', '7g7f')), null);
  collector.push(info(1, 4, 'cp 20', '2g2f'));
  assert.equal(collector.push(info(2, 4, 'cp 8', '7g7f')).depth, 4);
});

test('1 位が読み飛ばされて 2 位から始まった反復も新しい組にする', () => {
  const collector = new PvCollector(2);
  collector.push(info(1, 3, 'cp 10', '7g7f'));
  collector.push(info(2, 3, 'cp 5', '2g2f'));
  assert.equal(collector.push(info(2, 4, 'cp 6', '2g2f')), null);
  assert.equal(collector.push(info(1, 4, 'cp 9', '7g7f')), null);
  assert.equal(collector.push(info(2, 4, 'cp 6', '2g2f')).depth, 4);
});
