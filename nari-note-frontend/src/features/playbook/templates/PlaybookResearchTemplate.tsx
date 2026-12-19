'use client';

import { type ComponentProps, type ReactNode, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, LayoutGrid, Network, Save, ScrollText, Undo2, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMediaQuery } from '@/lib/hooks';
import type { PlaybookMemberDto, PlaybookNodeSize, PlaybookSimilarBoardDto } from '@/lib/api/types';
import type { EngineLine } from '../hooks/usePlaybookAnalysis';
import type { AnalysisDuration, AnalysisEngineId, AnalysisLineCount } from '../utils/analysisEngine';
import type { PlaybookTree } from '../utils/playbookTree';
import {
  type ResearchDockHandle,
  type ResearchMove,
  type ResearchPanelId,
  BoardCard,
  PlaybookGraph,
  EngineLinesPanel,
  KifuPanel,
  MergePickBar,
  NextMovesPanel,
  PlaybookNameField,
  ResearchDock,
  ResearchMemoPanel,
  ShapeHeader,
  ShapeMembersPanel,
  SimilarBoardsPanel,
} from '../organisms';

// 盤と登録手に出す内容。保存していない局面を見ているときは手元で作る
export interface ResearchView {
  sfen: string;
  // 盤に描く局面。反転してノードに加わった局面をノードの向きで見ているときは sfen を反転したもの。手もこの向きで持つ
  boardSfen: string;
  // 後手側から見るか。局面や手の表記は変わらない
  isRotated: boolean;
  isFlipped: boolean;
  // 反転してノードに加わっているか
  isFlippedInNode: boolean;
  legalMoves: string[];
  lastMoveUsi?: string;
  ply: number;
  moves: ResearchMove[];
  isDraft: boolean;
  canForward: boolean;
}

// 表示中の局面が属する形。辺の途中の局面ではノードが無い
export interface ResearchShape {
  isNode: boolean;
  isRoot: boolean;
  name: string;
  memo: string;
  size: PlaybookNodeSize;
  members: PlaybookMemberDto[];
  similar: PlaybookSimilarBoardDto[];
  // 類似局面と統合局面はサーバーで求めるので、届くまで空になる
  isInspecting: boolean;
  boardId?: string;
}

interface PlaybookResearchTemplateProps {
  playbookName: string;
  onRenamePlaybook: (name: string) => void;
  // 定跡グラフに描く木。保存していない手と名前も含む
  tree: PlaybookTree;
  view: ResearchView;
  shape: ResearchShape;
  draft: { moveCount: number; joinCount: number; isSaving: boolean; onSave: () => void; onDiscard: () => void };
  analysis: {
    isLoading: boolean;
    isAnalyzing: boolean;
    isAvailable: boolean;
    hasError: boolean;
    depth: number;
    lines: EngineLine[];
    isPaused: boolean;
    engine: AnalysisEngineId;
    onEngineChange: (engine: AnalysisEngineId) => void;
    lineCount: AnalysisLineCount;
    onLineCountChange: (lineCount: AnalysisLineCount) => void;
    duration: AnalysisDuration;
    onDurationChange: (duration: AnalysisDuration) => void;
  };
  isBusy: boolean;
  errorMessage?: string;
  selectedMoveIndex: number;
  onSelectMove: (index: number) => void;
  onNavigate: (sfen: string) => void;
  onNavigateBoard: (boardId: string) => void;
  onFirst: () => void;
  onBack: () => void;
  onForward: () => void;
  forwardSfen?: string;
  forwardChoices: ComponentProps<typeof BoardCard>['forwardChoices'];
  onChooseForward: (index: number) => void;
  onMove: (usi: string) => void;
  onChangeCondition: (transitionId: number, condition: string) => void;
  onDeleteTransition: (transitionId: number) => void;
  onDeleteEdge: ComponentProps<typeof PlaybookGraph>['onDeleteEdge'];
  onDeletePosition: () => void;
  onRename: (name: string) => void;
  onResize: (size: PlaybookNodeSize) => void;
  onSaveMemo: (memo: string) => void;
  onMerge: (boardId: string) => void;
  // 表示中の局面を、指定した局面のノードへ加える
  onMergeInto: (targetSfen: string, flipped: boolean) => void;
  onSplit: (boardId: string) => void;
  kifu: ComponentProps<typeof KifuPanel>;
  onFlip: () => void;
}

type ResearchTab = 'moves' | 'graph' | 'ai' | 'similar' | 'memo' | 'kifu';

const cardClass = 'flex min-h-0 flex-col gap-2 rounded-xl border border-brand-border bg-white p-2.5 shadow-sm';
const tabListClass = 'grid h-auto w-full rounded-lg bg-brand-bg-gradient-to p-1';
const tabTriggerClass =
  'flex h-8 items-center gap-1 rounded-md text-xs data-[state=active]:bg-white data-[state=active]:font-bold data-[state=active]:text-brand-text';

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={`${cardClass} ${className ?? ''}`}>{children}</section>;
}

function GraphLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-brand-secondary-text">
      <span className="flex items-center gap-1.5">
        <span className="w-5 border-t-[1.5px] border-shogi-koma-edge" aria-hidden="true" />
        保存済み
      </span>
      <span className="flex items-center gap-1.5">
        <span className="w-5 border-t-[1.5px] border-dashed border-brand-secondary-text" aria-hidden="true" />
        未保存
      </span>
      <span className="flex items-center gap-1.5">
        <span className="w-5 border-t-2 border-dashed border-orange-700" aria-hidden="true" />
        条件付き
      </span>
    </div>
  );
}

export function PlaybookResearchTemplate(props: PlaybookResearchTemplateProps) {
  const {
    playbookName,
    onRenamePlaybook,
    tree,
    view,
    shape,
    draft,
    analysis,
    isBusy,
    errorMessage,
    selectedMoveIndex,
    onSelectMove,
    onNavigate,
    onNavigateBoard,
    onFirst,
    onBack,
    onForward,
    forwardSfen,
    forwardChoices,
    onChooseForward,
    onMove,
    onChangeCondition,
    onDeleteTransition,
    onDeleteEdge,
    onDeletePosition,
    onRename,
    onResize,
    onSaveMemo,
    onMerge,
    onMergeInto,
    onSplit,
    kifu,
    onFlip,
  } = props;
  const isWide = useMediaQuery('(min-width: 1024px)');
  const [tab, setTab] = useState<ResearchTab>('moves');
  const dockRef = useRef<ResearchDockHandle>(null);
  const [visiblePanels, setVisiblePanels] = useState<ReadonlySet<ResearchPanelId>>(new Set());
  const isSimilarVisible = isWide ? visiblePanels.has('similar') : tab === 'similar';
  const highlightedNodeIds = isSimilarVisible
    ? new Set(shape.similar.flatMap((s) => tree.boardsById.get(s.boardId)?.nodeId ?? []))
    : undefined;
  const hasDraft = draft.moveCount + draft.joinCount > 0;
  const scores = Object.fromEntries(analysis.lines.map((l) => [l.usi, l.score]));

  // 追加先を選んでいる間に別の局面へ移ったら、選ぶのをやめる
  const [picking, setPicking] = useState<{ sfen: string; nodeId?: number; isFlipped?: boolean } | null>(null);
  const pick = picking?.sfen === view.sfen ? picking : null;
  const pickedBoards = pick?.nodeId === undefined ? [] : [...tree.boards.values()].filter((b) => b.nodeId === pick.nodeId);
  const pickedNode = pick?.nodeId === undefined ? undefined : tree.nodes.get(pick.nodeId);
  const pickedName =
    pickedBoards.length === 0 ? undefined : pickedNode?.name || (pickedBoards.some((b) => b.sfen === tree.rootSfen) ? '開始' : '名前なし');
  const startMerge = () => {
    setPicking({ sfen: view.sfen, isFlipped: view.isFlippedInNode });
    if (isWide) dockRef.current?.show('graph');
    else setTab('graph');
  };
  const graphPick = pick
    ? { selectedNodeId: pick.nodeId, onPick: (nodeId: number) => setPicking({ ...pick, sfen: view.sfen, nodeId }) }
    : undefined;
  const mergeBar = pick && (
    <MergePickBar
      targetName={pickedName}
      isFlipped={pick.isFlipped ?? false}
      isBusy={isBusy}
      onToggleFlip={() => setPicking({ ...pick, isFlipped: !pick.isFlipped })}
      onCancel={() => setPicking(null)}
      onConfirm={() => {
        if (pickedBoards.length === 0) return;
        onMergeInto(pickedBoards[0].sfen, pick.isFlipped ?? false);
        setPicking(null);
      }}
    />
  );

  const currentNodeId = tree.boards.get(view.sfen)?.nodeId;
  const nodeBoards = currentNodeId === undefined ? [] : [...tree.boards.values()].filter((b) => b.nodeId === currentNodeId);
  const nodeBoardIndex = nodeBoards.findIndex((b) => b.sfen === view.sfen);
  const firstBoardOf = new Map<number, string>();
  for (const b of tree.boards.values()) {
    if (b.nodeId !== undefined && !firstBoardOf.has(b.nodeId)) firstBoardOf.set(b.nodeId, b.sfen);
  }
  const existingNodes = [...tree.nodes.values()]
    .filter((n) => n.name && n.id !== currentNodeId && firstBoardOf.has(n.id))
    .map((n) => ({ id: n.id, name: n.name }));
  // 「ノードに追加」で選んだときと同じく、反転してノードに加わった局面ならその向きのまま加える
  const joinNode = (nodeId: number) => {
    const targetSfen = firstBoardOf.get(nodeId);
    if (targetSfen) onMergeInto(targetSfen, view.isFlippedInNode);
  };
  const shapeHeader = (
    <ShapeHeader
      sfen={view.sfen}
      name={shape.name}
      existingNodes={existingNodes}
      size={shape.size}
      isDraft={view.isDraft}
      canDelete={!shape.isRoot}
      isBusy={isBusy}
      similarCount={shape.similar.length}
      nodeBoards={{
        index: nodeBoardIndex,
        count: nodeBoards.length,
        onSwitch: (offset) => onNavigate(nodeBoards[(nodeBoardIndex + offset + nodeBoards.length) % nodeBoards.length].sfen),
      }}
      onRename={onRename}
      onJoin={joinNode}
      onResize={onResize}
      onDelete={onDeletePosition}
      onShowSimilar={() => (isWide ? dockRef.current?.show('similar') : setTab('similar'))}
      onStartMerge={startMerge}
    />
  );
  const boardCard = (
    <BoardCard
      sfen={view.boardSfen}
      legalMoves={view.legalMoves}
      lastMoveUsi={view.lastMoveUsi}
      size={isWide ? 'lg' : 'md'}
      fit={isWide}
      disabled={isBusy}
      canBack={view.ply > 0}
      canForward={view.canForward}
      isRotated={view.isRotated}
      isFlipped={view.isFlipped}
      onMove={onMove}
      onFirst={onFirst}
      onBack={onBack}
      onForward={onForward}
      forwardChoices={forwardChoices}
      onChooseForward={onChooseForward}
      onFlip={onFlip}
    />
  );
  const nextMoves = (
    <NextMovesPanel
      moves={view.moves}
      isNode={shape.isNode}
      scores={scores}
      selectedIndex={selectedMoveIndex}
      className="min-h-0 flex-1"
      onSelect={onSelectMove}
      onGo={onMove}
      onChangeCondition={onChangeCondition}
      onDeleteTransition={onDeleteTransition}
    />
  );
  const engine = (
    <EngineLinesPanel
      isLoading={analysis.isLoading}
      isAnalyzing={analysis.isAnalyzing}
      isAvailable={analysis.isAvailable}
      hasError={analysis.hasError}
      isPaused={analysis.isPaused}
      depth={analysis.depth}
      lines={analysis.lines}
      engine={analysis.engine}
      onEngineChange={analysis.onEngineChange}
      lineCount={analysis.lineCount}
      onLineCountChange={analysis.onLineCountChange}
      duration={analysis.duration}
      onDurationChange={analysis.onDurationChange}
      registeredUsis={view.moves.map((m) => m.usi)}
      disabled={isBusy}
      onPlay={onMove}
    />
  );
  const memo = (
    <ResearchMemoPanel key={`${view.sfen}-${shape.memo}`} plain={isWide} memo={shape.memo} isBusy={isBusy} onSave={onSaveMemo} />
  );
  const kifuPanel = <KifuPanel {...kifu} />;
  const hasRelated = shape.similar.length > 0 || shape.members.length > 1;
  const similarEmptyText = !shape.isNode ? '手順の途中（局面名を付けると表示）' : shape.isInspecting ? '読み込み中...' : '類似局面なし';
  const similar = hasRelated ? (
    <div className="flex flex-col gap-4">
      <SimilarBoardsPanel plain isRotated={view.isRotated} currentSfen={view.boardSfen} similar={shape.similar} isBusy={isBusy} onView={onNavigateBoard} onMerge={onMerge} />
      <ShapeMembersPanel plain isRotated={view.isRotated} currentSfen={view.boardSfen} members={shape.members} isBusy={isBusy} onView={onNavigateBoard} onSplit={onSplit} />
    </div>
  ) : (
    <p className="text-sm text-brand-secondary-text">{similarEmptyText}</p>
  );
  const movesTabLabel = view.moves.length > 0 ? `登録手 ${view.moves.length}` : '登録手';
  const similarTabLabel = shape.similar.length > 0 ? `類似局面 ${shape.similar.length}` : '類似局面';
  const header = (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0 flex-1">
        <nav aria-label="パンくずリスト" className="flex items-center gap-1 text-xs text-brand-secondary-text">
          <Link href="/playbooks" className="hover:text-brand-primary-dark">
            マイ定跡
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>研究盤</span>
        </nav>
        <PlaybookNameField name={playbookName} isBusy={isBusy} onRename={onRenamePlaybook} />
      </div>
      <div className="flex items-center gap-2">
        {isWide && (
          <Button variant="ghost" size="sm" onClick={() => dockRef.current?.reset()}>
            <LayoutGrid aria-hidden="true" />
            レイアウト初期化
          </Button>
        )}
        {hasDraft && (
          <>
            <span
              className="flex h-8 items-center gap-1.5 rounded-full border border-dashed border-brand-secondary-text px-3 text-xs text-brand-secondary-text"
              aria-live="polite"
            >
              未保存の変更
              {draft.moveCount > 0 && <b className="text-brand-text">{draft.moveCount}手</b>}
              {draft.joinCount > 0 && <b className="text-brand-text">ノード追加 {draft.joinCount}</b>}
            </span>
            <Button variant="outline" size="sm" disabled={draft.isSaving} onClick={draft.onDiscard}>
              <Undo2 aria-hidden="true" />
              破棄
            </Button>
          </>
        )}
        <Button size="sm" disabled={!hasDraft || draft.isSaving} onClick={draft.onSave}>
          <Save aria-hidden="true" />
          {draft.isSaving ? '保存中' : '保存'}
        </Button>
      </div>
    </header>
  );

  if (!isWide) {
    return (
      <div className="flex flex-col gap-2 px-2 py-2">
        {header}
        {errorMessage && <ErrorAlert message={errorMessage} />}
        {shapeHeader}
        {boardCard}
        <Tabs value={tab} onValueChange={(v) => setTab(v as ResearchTab)} className="flex flex-col gap-2">
          <TabsList className={`${tabListClass} grid-cols-6`}>
            <TabsTrigger value="moves" className={`${tabTriggerClass} h-12 text-[11px]`}>
              {movesTabLabel}
            </TabsTrigger>
            <TabsTrigger value="graph" className={`${tabTriggerClass} h-12 flex-col gap-0.5 text-[11px] [&_svg]:size-4`}>
              <Network className="h-4 w-4" aria-hidden="true" />
              グラフ
            </TabsTrigger>
            <TabsTrigger value="ai" className={`${tabTriggerClass} h-12 flex-col gap-0.5 text-[11px] [&_svg]:size-4`}>
              <Zap className="h-4 w-4" aria-hidden="true" />
              AI候補手
            </TabsTrigger>
            <TabsTrigger value="similar" className={`${tabTriggerClass} h-12 text-[11px]`}>
              {similarTabLabel}
            </TabsTrigger>
            <TabsTrigger value="memo" className={`${tabTriggerClass} h-12 text-[11px]`}>
              メモ
            </TabsTrigger>
            <TabsTrigger value="kifu" className={`${tabTriggerClass} h-12 flex-col gap-0.5 text-[11px] [&_svg]:size-4`}>
              <ScrollText className="h-4 w-4" aria-hidden="true" />
              棋譜
            </TabsTrigger>
          </TabsList>
          <TabsContent value="moves" className="mt-0">
            <Card>{nextMoves}</Card>
          </TabsContent>
          <TabsContent value="graph" className="mt-0">
            <Card>
              {mergeBar}
              <PlaybookGraph
                tree={tree}
                currentSfen={view.sfen}
                nextSfen={forwardSfen}
                pick={graphPick}
                onSelect={onNavigate}
                onDeleteEdge={onDeleteEdge}
                className="h-[60dvh]"
              />
              <GraphLegend />
            </Card>
          </TabsContent>
          <TabsContent value="ai" className="mt-0">
            <Card>{engine}</Card>
          </TabsContent>
          <TabsContent value="similar" className="mt-0">
            <Card>{similar}</Card>
          </TabsContent>
          <TabsContent value="memo" className="mt-0">
            {memo}
          </TabsContent>
          <TabsContent value="kifu" className="mt-0">
            <Card className="max-h-[70dvh]">{kifuPanel}</Card>
          </TabsContent>
        </Tabs>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-2 px-4 py-3">
      {header}
      {errorMessage && <ErrorAlert message={errorMessage} />}
      <ResearchDock
        ref={dockRef}
        className="h-[calc(100dvh-9rem)] min-h-[560px]"
        titles={{
          graph: '定跡グラフ',
          board: '盤面',
          moves: movesTabLabel,
          ai: 'AI候補手',
          similar: similarTabLabel,
          memo: '研究メモ',
          kifu: '棋譜',
        }}
        panels={{
          graph: (
            <>
              {mergeBar}
              <PlaybookGraph
                tree={tree}
                currentSfen={view.sfen}
                nextSfen={forwardSfen}
                highlightedNodeIds={highlightedNodeIds}
                pick={graphPick}
                onSelect={onNavigate}
                onDeleteEdge={onDeleteEdge}
                className="min-h-0 flex-1"
              />
              <GraphLegend />
            </>
          ),
          board: (
            <div className="flex min-h-0 flex-1 flex-col gap-2">
              {shapeHeader}
              {boardCard}
            </div>
          ),
          moves: nextMoves,
          ai: engine,
          similar,
          memo,
          kifu: kifuPanel,
        }}
        onVisibilityChange={setVisiblePanels}
      />
    </div>
  );
}
