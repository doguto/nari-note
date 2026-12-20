'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { GitBranch, House, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  type Chain,
  type ChainMove,
  type ChainStart,
  type CollapsedGraph,
  type CollapsedNode,
  collapseGraph,
  focusChains,
  isChipOf,
  isStubId,
} from '../utils/collapseGraph';
import { type BaseLayout, NODE_DIMENSIONS, expandLabels, layoutGraph } from '../utils/graphLayout';
import { isDraftBoard, isDraftNodeId } from '../utils/draftTree';
import { DEFAULT_NODE_SIZE } from '../utils/nodeSize';
import type { PlaybookTree } from '../utils/playbookTree';
import { usePanZoom } from '../hooks/usePanZoom';

interface PlaybookGraphProps {
  tree: PlaybookTree;
  currentSfen: string;
  // → で進む先。表示中の局面の次の手として描く
  nextSfen?: string;
  // 類似局面を見ているときに、その局面のノードを目立たせる
  highlightedNodeIds?: ReadonlySet<number>;
  className?: string;
  // 指定すると、ノードを押しても移動せずに選ぶだけになる
  pick?: { selectedNodeId?: number; onPick: (nodeId: number) => void };
  onSelect: (sfen: string) => void;
  onDeleteEdge: (starts: ChainStart[]) => void;
}

const MOVE_CHAR_WIDTH = 12;
const CHIP_HEIGHT = 22;
const CONDITION_HEIGHT = 20;
const OMISSION_HEIGHT = 20;
// 表示中の局面を、色だけでなく枠でも見分けられるようにする
const CURRENT_RING = 'ring-2 ring-orange-500 ring-offset-2';
// 札の間に線が見えるだけ空ける。下の pt-3 / gap-3 と同じ値
const FOCUS_GAP = 12;
// 分かれ目の点。線の交差と見分けがつく大きさにする
const JUNCTION_RADIUS = 3;
const EDGE_COLOR = {
  conditional: { stroke: 'stroke-orange-700', fill: 'fill-orange-700' },
  draft: { stroke: 'stroke-brand-secondary-text', fill: 'fill-brand-secondary-text' },
  saved: { stroke: 'stroke-shogi-koma-edge', fill: 'fill-shogi-koma-edge' },
};

const EMPTY_BASE = { layout: { nodes: [], edges: [], width: 0, height: 0 }, chains: [] };

type FocusItem = { kind: 'omission' } | { kind: 'move'; move: ChainMove; isCurrent: boolean };

// 表示中の局面を通る辺では、省略記号の代わりに表示中の局面と次の手を並べる
function focusItems(chain: Chain): FocusItem[] | undefined {
  const { focus } = chain;
  if (!focus) return undefined;
  return [
    ...(focus.isOmittedBefore ? [{ kind: 'omission' } as const] : []),
    ...(focus.move ? [{ kind: 'move', move: focus.move, isCurrent: true } as const] : []),
    ...(focus.next ? [{ kind: 'move', move: focus.next, isCurrent: false } as const] : []),
    ...(focus.isOmittedAfter ? [{ kind: 'omission' } as const] : []),
  ];
}

// 表示中の局面がどの手でも幅が変わらないよう、辺の手すべてで幅を決める
function labelWidth(chain: Chain): number {
  const moves = [chain.first, ...chain.moves, ...chain.lastMoves].filter((m) => m !== undefined);
  const moveWidth = Math.max(0, ...moves.map((m) => m.label.length * MOVE_CHAR_WIDTH + 16));
  const conditionWidth = chain.condition ? chain.condition.length * 11 + 34 : 0;
  return Math.max(moveWidth, conditionWidth) + 8;
}

function headHeight(chain: Chain): number {
  return (chain.first ? CHIP_HEIGHT : 0) + (chain.condition ? CONDITION_HEIGHT : 0);
}

function labelHeight(chain: Chain): number {
  const items = focusItems(chain);
  if (!items) return headHeight(chain) + (chain.isOmitted ? OMISSION_HEIGHT : 0);
  return headHeight(chain) + items.reduce((sum, item) => sum + FOCUS_GAP + (item.kind === 'move' ? CHIP_HEIGHT : OMISSION_HEIGHT), 0);
}

const withLabelSize = (chain: Chain) => ({ ...chain, labelWidth: labelWidth(chain), labelHeight: labelHeight(chain) });

function Omission() {
  return (
    <span title="省略" className="rounded-full bg-brand-bg-light px-1 text-sm font-bold leading-4 text-brand-secondary-text">
      ⋮
    </span>
  );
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
        isCurrent
          ? cn('border-brand-primary-dark bg-brand-primary-light text-brand-text', CURRENT_RING)
          : 'border-brand-border/60 bg-white text-brand-text hover:bg-brand-primary-light',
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

export function PlaybookGraph({ tree, currentSfen, nextSfen, highlightedNodeIds, className, pick, onSelect, onDeleteEdge }: PlaybookGraphProps) {
  const isPicking = !!pick;
  const current = tree.boards.get(currentSfen)?.nodeId;
  // まとめる先には、ふだん線に畳んでいるノードも選べる
  const collapsed = useMemo(() => collapseGraph(tree, isPicking), [tree, isPicking]);
  // 表示中の局面の札で辺が伸びても ELK では並べ直さず、並べた後に下をずらす
  const [base, setBase] = useState<{ graph?: CollapsedGraph; layout: BaseLayout<CollapsedNode>; chains: Chain[] }>(EMPTY_BASE);
  const [hasLayoutError, setHasLayoutError] = useState(false);
  useEffect(() => {
    let isLatest = true;
    // 描くときの focusChains から、表示中の局面の札だけを除いた形で並べる。
    // まとめる先を選ぶ間は focusChains(tree, collapsed) と同じく分岐点から出る辺の 1 手目を描かず、
    // それ以外は表示中の局面を必ず渡すので、1 手目は collapsed.chains のまま残る
    const chains = (isPicking ? focusChains(tree, collapsed) : collapsed.chains).map(withLabelSize);
    layoutGraph(collapsed.nodes, chains, collapsed.rootId)
      .then((layout) => {
        if (!isLatest) return;
        setBase({ graph: collapsed, layout, chains });
        setHasLayoutError(false);
      })
      .catch((error: unknown) => {
        // 失敗しても前の形の配置は残し、描けなかったことだけを示す
        console.error('Failed to layout playbook graph', error);
        if (isLatest) setHasLayoutError(true);
      });
    return () => {
      isLatest = false;
    };
  }, [tree, collapsed, isPicking]);
  const layout = useMemo(() => {
    // 並べ直している間は、前の形の配置をそのまま描く
    const chains =
      base.graph === collapsed ? focusChains(tree, collapsed, isPicking ? undefined : currentSfen, nextSfen) : base.chains;
    return { ...expandLabels(base.layout, chains.map(withLabelSize)), rootId: collapsed.rootId };
  }, [tree, collapsed, base, isPicking, currentSfen, nextSfen]);
  const currentNode = layout.nodes.find((p) => !p.node.isStub && p.node.id === current);
  // 分岐点は見えない点なので、そこに着く手の札が描かれていれば、点を出さずに札で示す
  const currentChip =
    !isPicking && (!currentNode || currentNode.node.isJunction) ? layout.edges.find((e) => isChipOf(e.edge, currentSfen)) : undefined;
  // 分岐点に来た手を線の上に描いていれば、点ではなくその札で示す
  const showsArrival = !isPicking && currentNode?.node.isJunction && layout.edges.some((e) => e.edge.focus?.move?.sfen === currentSfen);
  const currentNodeId = currentChip || showsArrival ? undefined : current;
  const { containerRef, view, animating, centerOn, resetOn, zoomBy, fit, handlers } = usePanZoom();
  const hasCentered = useRef(false);
  const isDraftSfen = (sfen: string) => isDraftBoard(tree, sfen);

  const resetToRoot = () => {
    const root = layout.nodes.find((p) => p.node.id === layout.rootId);
    if (root) resetOn({ x: root.x, y: root.y });
  };

  useEffect(() => {
    const edge = layout.edges.find((e) => e.edge.focus);
    const target = currentChip
      ? { x: currentChip.lane.x, y: currentChip.lane.top + headHeight(currentChip.edge) - CHIP_HEIGHT / 2 }
      : currentNode
        ? { x: currentNode.x, y: currentNode.y }
        : edge
          ? { x: edge.lane.x, y: edge.lane.top + edge.edge.labelHeight / 2 }
          : null;
    if (!target) return;
    centerOn(target, hasCentered.current);
    hasCentered.current = true;
  }, [currentNode, currentChip, layout, centerOn]);

  return (
    <div className={cn('relative overflow-hidden rounded-lg border border-brand-border/60 bg-brand-bg-light/50', className)}>
      <div ref={containerRef} className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing" {...handlers}>
        <div
          className={cn('relative origin-top-left', animating && 'transition-transform duration-300 ease-out')}
          style={{ width: layout.width, height: layout.height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        >
          <svg width={layout.width} height={layout.height} className="absolute inset-0" aria-hidden="true">
            {layout.edges.map(({ edge, path, junctions }, i) => {
              const isDraft = edge.lastMoves.every((m) => isDraftSfen(m.sfen));
              const color = EDGE_COLOR[edge.isConditional ? 'conditional' : isDraft ? 'draft' : 'saved'];
              return (
                <g key={i}>
                  <path
                    d={path}
                    fill="none"
                    strokeWidth={edge.isConditional ? 2 : 1.5}
                    strokeDasharray={edge.isConditional ? '6 5' : isDraft ? '3 4' : undefined}
                    className={color.stroke}
                  />
                  {junctions.map(([x, y]) => (
                    <circle key={`${x},${y}`} cx={x} cy={y} r={JUNCTION_RADIUS} className={color.fill} />
                  ))}
                </g>
              );
            })}
          </svg>

          {layout.edges.map((placed, i) => {
            const { edge, lane } = placed;
            const open = isStubId(edge.to);
            const { first } = edge;
            const headBottom = lane.top + headHeight(edge);
            const items = focusItems(edge);
            const showsOmission = !items && (first ? edge.isOmitted : open);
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
                  {first && (
                    <div className="relative">
                      <MoveChip
                        move={first}
                        isCurrent={placed === currentChip}
                        isDraft={edge.starts.every((s) => isDraftSfen(s.sfen))}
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
                          onClick={() => onDeleteEdge(edge.starts)}
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                  {items && (
                    <div className="flex flex-col items-center gap-3 pt-3">
                      {items.map((item, j) =>
                        item.kind === 'omission' ? (
                          <Omission key={j} />
                        ) : (
                          <MoveChip
                            key={j}
                            move={item.move}
                            isCurrent={item.isCurrent}
                            isDraft={isDraftSfen(item.move.sfen)}
                            disabled={isPicking}
                            onSelect={onSelect}
                          />
                        ),
                      )}
                    </div>
                  )}
                </div>
                {showsOmission && (
                  <div
                    className="absolute flex -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: lane.x,
                      top: open ? headBottom + OMISSION_HEIGHT / 2 : (headBottom + lane.bottom) / 2,
                    }}
                  >
                    <Omission />
                  </div>
                )}
              </div>
            );
          })}

          {layout.nodes
            .filter(({ node }) => !node.isStub && !node.isFork)
            .map(({ node, x, y, width, height }) => {
              const isCurrent = node.id === currentNodeId;
              const isDraft = isDraftNodeId(node.id);
              const isPicked = pick?.selectedNodeId === node.id;
              const isEnlarged = node.size !== DEFAULT_NODE_SIZE;
              const isUnpickable = isPicking && node.id === current;
              const currentRing = isCurrent && !isPicking && CURRENT_RING;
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
                        ? 'h-3 w-3 bg-brand-primary-dark'
                        : isPicked
                          ? 'h-4 w-4 border-2 border-orange-700 bg-orange-50'
                          : isPicking
                            ? 'h-2.5 w-2.5 bg-shogi-koma-edge hover:scale-150'
                            : 'h-4 w-4 bg-shogi-koma-edge opacity-0 hover:opacity-100 focus-visible:opacity-100',
                      isDraft && !isCurrent && 'border border-dashed border-brand-secondary-text bg-white',
                      // 分岐点は小さいので、選ぶ間は指でも押せるよう当たり判定を広げる
                      isPicking && !isUnpickable && 'before:absolute before:-inset-3 before:content-[""]',
                      isUnpickable && 'opacity-50',
                      currentRing,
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
                    'absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 font-bold text-brand-text outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
                    isCurrent
                      ? cn('bg-brand-primary-light', isEnlarged ? 'border-2 border-black' : 'border border-brand-primary-dark')
                      : isPicked
                        ? 'border-2 border-orange-700 bg-orange-50'
                        : highlightedNodeIds?.has(node.id)
                          ? 'border-2 border-dashed border-orange-700 bg-orange-50'
                          : cn('bg-white hover:border-brand-primary-dark', isEnlarged ? 'border-2 border-black' : 'border border-brand-border'),
                    isDraft && 'border-dashed',
                    isUnpickable && 'opacity-50',
                    currentRing,
                  )}
                  style={{ left: x, top: y, width, height, fontSize: NODE_DIMENSIONS[node.size].fontSize }}
                  onClick={onClick}
                >
                  {node.label}
                  {node.positionCount > 1 && (
                    <span className="text-brand-primary-dark" style={{ fontSize: NODE_DIMENSIONS[node.size].countFontSize }}>
                      ×{node.positionCount}
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </div>
      {hasLayoutError && (
        <p role="alert" className="absolute left-2 top-2 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs text-red-800">
          定跡グラフを描けませんでした。手を追加・削除するか、ページを開き直すと描き直します
        </p>
      )}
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
