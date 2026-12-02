'use client';

import { useEffect, useMemo, useRef } from 'react';
import { GitBranch, House, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { type Chain, type ChainMove, type CollapsedNode, collapseGraph } from '../utils/collapseGraph';
import { NODE_HEIGHT, layoutGraph } from '../utils/graphLayout';
import { isDraftBoard, isDraftNodeId } from '../utils/draftTree';
import type { PlaybookTree } from '../utils/playbookTree';
import { usePanZoom } from '../hooks/usePanZoom';

interface PlaybookGraphProps {
  tree: PlaybookTree;
  currentSfen: string;
  // 類似局面を見ているときに、その局面のノードを目立たせる
  highlightedNodeIds?: ReadonlySet<number>;
  className?: string;
  // 指定すると、ノードを押しても移動せずに選ぶだけになる
  pick?: { selectedNodeId?: number; onPick: (nodeId: number) => void };
  onSelect: (sfen: string) => void;
  onDeleteEdge: (firstSfen: string, transitionId: number) => void;
}

const MOVE_CHAR_WIDTH = 12;
const CHIP_HEIGHT = 22;
const CONDITION_HEIGHT = 20;
const OMISSION_HEIGHT = 20;
// 形を出る手は形のすぐ下、形に入る手は形のすぐ上に置く
function labelWidth(chain: Chain): number {
  const moveWidth = Math.max(...chain.moves.map((m) => m.label.length * MOVE_CHAR_WIDTH + 16));
  const conditionWidth = chain.condition ? chain.condition.length * 11 + 34 : 0;
  return Math.max(moveWidth, conditionWidth) + 8;
}

function hiddenMoves(chain: Chain): ChainMove[] {
  return chain.to < 0 ? chain.moves.slice(1) : chain.moves.slice(1, -1);
}

function headHeight(chain: Chain): number {
  return CHIP_HEIGHT + (chain.condition ? CONDITION_HEIGHT : 0);
}

function labelHeight(chain: Chain): number {
  const omission = hiddenMoves(chain).length > 0 ? OMISSION_HEIGHT : 6;
  if (chain.to < 0) return headHeight(chain) + (chain.moves.length > 1 ? omission : 0);
  return headHeight(chain) + (chain.moves.length > 1 ? omission + CHIP_HEIGHT : 0);
}

interface MoveChipProps {
  move: ChainMove;
  isCurrent: boolean;
  isDraft: boolean;
  disabled: boolean;
  onSelect: (sfen: string) => void;
}

function MoveChip({ move, isCurrent, isDraft, disabled, onSelect }: MoveChipProps) {
  return (
    <button
      type="button"
      aria-current={isCurrent ? 'location' : undefined}
      disabled={disabled}
      className={cn(
        'whitespace-nowrap rounded-full border px-2 text-xs font-bold leading-5',
        isCurrent ? 'border-brand-primary-dark bg-brand-primary-dark text-white' : 'border-brand-border/60 bg-white text-brand-text hover:bg-brand-primary-light',
        isDraft && 'border-dashed',
        isDraft && !isCurrent && 'border-brand-secondary-text text-brand-secondary-text',
        disabled && 'pointer-events-none opacity-50',
      )}
      onClick={() => onSelect(move.sfen)}
    >
      {move.label}
    </button>
  );
}

export function PlaybookGraph({ tree, currentSfen, highlightedNodeIds, className, pick, onSelect, onDeleteEdge }: PlaybookGraphProps) {
  const layout = useMemo(() => {
    const collapsed = collapseGraph(tree);
    const chains = collapsed.chains.map((c) => ({ ...c, labelWidth: labelWidth(c), labelHeight: labelHeight(c) }));
    return { ...layoutGraph<CollapsedNode, (typeof chains)[number]>(collapsed.nodes, chains, collapsed.rootId), rootId: collapsed.rootId };
  }, [tree]);
  const { containerRef, view, animating, centerOn, resetOn, zoomBy, fit, handlers } = usePanZoom();
  const hasCentered = useRef(false);
  const current = tree.boards.get(currentSfen)?.nodeId;
  const isDraftMove = (m: ChainMove) => isDraftBoard(tree, m.sfen);
  const isPicking = !!pick;

  const resetToRoot = () => {
    const root = layout.nodes.find((p) => p.node.id === layout.rootId);
    if (root) resetOn({ x: root.x, y: root.y });
  };

  useEffect(() => {
    const node = layout.nodes.find((p) => !p.node.isStub && p.node.id === current);
    const edge = layout.edges.find((e) => e.edge.moves.some((m) => m.sfen === currentSfen));
    const target = node ? { x: node.x, y: node.y } : edge ? { x: edge.lane.x, y: (edge.lane.top + edge.lane.bottom) / 2 } : null;
    if (!target) return;
    centerOn(target, hasCentered.current);
    hasCentered.current = true;
  }, [current, currentSfen, layout, centerOn]);

  return (
    <div className={cn('relative overflow-hidden rounded-lg border border-brand-border/60 bg-brand-bg-light/50', className)}>
      <div ref={containerRef} className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing" {...handlers}>
        <div
          className={cn('relative origin-top-left', animating && 'transition-transform duration-300 ease-out')}
          style={{ width: layout.width, height: layout.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        >
          <svg width={layout.width} height={layout.height} className="absolute inset-0" aria-hidden="true">
            {layout.edges.map(({ edge, path }, i) => {
              const isDraft = isDraftMove(edge.moves[edge.moves.length - 1]);
              return (
                <path
                  key={i}
                  d={path}
                  fill="none"
                  strokeWidth={edge.isConditional ? 2 : 1.5}
                  strokeDasharray={edge.isConditional ? '6 5' : isDraft ? '3 4' : undefined}
                  className={edge.isConditional ? 'stroke-orange-700' : isDraft ? 'stroke-brand-secondary-text' : 'stroke-shogi-koma-edge'}
                />
              );
            })}
          </svg>

          {layout.edges.map(({ edge, lane }, i) => {
            const open = edge.to < 0;
            const first = edge.moves[0];
            const last = edge.moves[edge.moves.length - 1];
            const hidden = hiddenMoves(edge);
            const hiddenCurrent = hidden.find((m) => m.sfen === currentSfen);
            const single = edge.moves.length === 1 && !open;
            const headBottom = lane.top + headHeight(edge);
            // ノードの行き先は札の方を強調するので、手順の中では強調しない
            const isCurrentMove = (m: ChainMove) => m.sfen === currentSfen && !(edge.to >= 0 && m === last);
            return (
              <div key={`labels-${i}`}>
                <div
                  className="group absolute flex -translate-x-1/2 flex-col items-center gap-0.5"
                  style={{ left: lane.x, top: lane.top }}
                >
                  {edge.condition && (
                    <span className="flex items-center gap-1 whitespace-nowrap rounded-full border border-orange-200 bg-orange-50 px-1.5 text-[11px] leading-4 text-orange-800">
                      <GitBranch className="h-3 w-3" aria-hidden="true" />
                      {edge.condition}
                    </span>
                  )}
                  <div className="relative">
                    <MoveChip
                      move={first}
                      isCurrent={isCurrentMove(first)}
                      isDraft={isDraftMove(first)}
                      disabled={isPicking}
                      onSelect={onSelect}
                    />
                    {/* 辺の 1 手目から先をまとめて消す。普段は隠して、手にカーソルを合わせたときだけ出す */}
                    {!isPicking && (
                      <button
                        type="button"
                        aria-label={`${first.label}以降を削除`}
                        title="以降を削除"
                        className="absolute -right-2 -top-2 flex h-4 w-4 items-center justify-center rounded-full border border-brand-border bg-white text-brand-secondary-text opacity-0 hover:border-red-700 hover:text-red-700 focus-visible:opacity-100 group-hover:opacity-100"
                        onClick={() => onDeleteEdge(first.sfen, edge.transitionId)}
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                {hidden.length > 0 && (
                  <span
                    title={hiddenCurrent ? `${hidden.length}手省略（今は${hiddenCurrent.label}）` : `${hidden.length}手省略`}
                    className={cn(
                      'absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-1 text-sm font-bold leading-4',
                      hiddenCurrent ? 'bg-brand-primary-dark text-white' : 'bg-brand-bg-light text-brand-secondary-text',
                    )}
                    style={{
                      left: lane.x,
                      top: open ? headBottom + OMISSION_HEIGHT / 2 : (headBottom + lane.bottom - CHIP_HEIGHT) / 2,
                    }}
                  >
                    ⋮
                  </span>
                )}
                {!single && !open && (
                  <div className="absolute -translate-x-1/2 -translate-y-full" style={{ left: lane.x, top: lane.bottom }}>
                    <MoveChip move={last} isCurrent={isCurrentMove(last)} isDraft={isDraftMove(last)} disabled={isPicking} onSelect={onSelect} />
                  </div>
                )}
              </div>
            );
          })}

          {layout.nodes
            .filter(({ node }) => !node.isStub)
            .map(({ node, x, y, width }) => {
              const isCurrent = node.id === current;
              const isDraft = isDraftNodeId(node.id);
              const isPicked = pick?.selectedNodeId === node.id;
              const isUnpickable = isPicking && isCurrent;
              const onClick = () => (pick ? pick.onPick(node.id) : onSelect(node.sfen));
              if (node.isJunction) {
                return (
                  <button
                    key={node.id}
                    type="button"
                    aria-label="分岐点"
                    aria-current={isCurrent ? 'location' : undefined}
                    aria-pressed={isPicking ? isPicked : undefined}
                    disabled={isUnpickable}
                    className={cn(
                      'absolute -translate-x-1/2 -translate-y-1/2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
                      isCurrent
                        ? 'h-4 w-4 border-2 border-brand-primary-dark bg-brand-primary-light'
                        : isPicked
                          ? 'h-4 w-4 border-2 border-orange-700 bg-orange-50'
                          : 'h-2.5 w-2.5 bg-shogi-koma-edge hover:scale-150',
                      isDraft && !isCurrent && 'border border-dashed border-brand-secondary-text bg-white',
                      // 分岐点は小さいので、選ぶ間は指でも押せるよう当たり判定を広げる
                      isPicking && !isUnpickable && 'before:absolute before:-inset-3 before:content-[""]',
                      isUnpickable && 'opacity-50',
                    )}
                    style={{ left: x, top: y }}
                    onClick={onClick}
                  />
                );
              }
              return (
                <button
                  key={node.id}
                  type="button"
                  aria-current={isCurrent ? 'location' : undefined}
                  aria-pressed={isPicking ? isPicked : undefined}
                  disabled={isUnpickable}
                  className={cn(
                    'absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[13px] font-bold text-brand-text outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
                    isCurrent
                      ? 'border-2 border-brand-primary-dark bg-brand-primary-light'
                      : isPicked
                        ? 'border-2 border-orange-700 bg-orange-50'
                        : highlightedNodeIds?.has(node.id)
                          ? 'border-2 border-dashed border-orange-700 bg-orange-50'
                          : 'border border-brand-border bg-white hover:border-brand-primary-dark',
                    isDraft && 'border-dashed',
                    isUnpickable && 'opacity-50',
                  )}
                  style={{ left: x, top: y, width, height: NODE_HEIGHT }}
                  onClick={onClick}
                >
                  {node.label}
                  {node.positionCount > 1 && <span className="text-[10px] text-brand-primary-dark">×{node.positionCount}</span>}
                </button>
              );
            })}
        </div>
      </div>
      <div className="absolute bottom-2 right-2 flex overflow-hidden rounded-md border border-brand-border bg-white shadow-sm">
        <button
          type="button"
          aria-label="開始局面を等倍で表示"
          title="開始局面を等倍で表示"
          className="border-r border-brand-border p-1.5 text-brand-text hover:bg-brand-primary-light"
          onClick={resetToRoot}
        >
          <House className="h-4 w-4" aria-hidden="true" />
        </button>
        <button type="button" aria-label="縮小" title="縮小" className="p-1.5 text-brand-text hover:bg-brand-primary-light" onClick={() => zoomBy(1 / 1.25)}>
          <ZoomOut className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="flex w-11 items-center justify-center border-x border-brand-border text-[11px] tabular-nums text-brand-secondary-text">
          {Math.round(view.scale * 100)}%
        </span>
        <button type="button" aria-label="拡大" title="拡大" className="p-1.5 text-brand-text hover:bg-brand-primary-light" onClick={() => zoomBy(1.25)}>
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="全体表示"
          title="全体表示"
          className="border-l border-brand-border p-1.5 text-brand-text hover:bg-brand-primary-light"
          onClick={() => fit(layout.width, layout.height)}
        >
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
