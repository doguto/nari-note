'use client';

import { type ReactNode, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Network, Save, Undo2, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ErrorAlert } from '@/components/ui';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMediaQuery } from '@/lib/hooks';
import type { EngineLineDto, PlaybookMemberDto, PlaybookSimilarBoardDto } from '@/lib/api/types';
import type { AnalysisEngineId, AnalysisLineCount } from '../utils/analysisEngine';
import type { PlaybookTree } from '../utils/playbookTree';
import {
  type ResearchMove,
  BoardCard,
  PlaybookGraph,
  EngineLinesPanel,
  NextMovesPanel,
  ResearchMemoPanel,
  ShapeHeader,
  ShapeMembersPanel,
  SimilarBoardsPanel,
} from '../organisms';

// 盤と登録手に出す内容。保存していない局面を見ているときは手元で作る
export interface ResearchView {
  sfen: string;
  legalMoves: string[];
  lastMoveUsi?: string;
  ply: number;
  moves: ResearchMove[];
  isDraft: boolean;
}

// 表示中の局面が属する形。辺の途中の局面ではノードが無い
export interface ResearchShape {
  isNode: boolean;
  isRoot: boolean;
  name: string;
  memo: string;
  nameSuggestions: string[];
  members: PlaybookMemberDto[];
  similar: PlaybookSimilarBoardDto[];
  // 類似局面と統合局面はサーバーで求めるので、届くまで空になる
  isInspecting: boolean;
  boardId?: string;
}

interface PlaybookResearchTemplateProps {
  playbookName: string;
  // 定跡グラフに描く木。保存していない手と名前も含む
  tree: PlaybookTree;
  view: ResearchView;
  shape: ResearchShape;
  draft: { count: number; isSaving: boolean; onSave: () => void; onDiscard: () => void };
  analysis: {
    isLoading: boolean;
    isAnalyzing: boolean;
    isAvailable: boolean;
    hasError: boolean;
    depth: number;
    lines: EngineLineDto[];
    engine: AnalysisEngineId;
    onEngineChange: (engine: AnalysisEngineId) => void;
    lineCount: AnalysisLineCount;
    onLineCountChange: (lineCount: AnalysisLineCount) => void;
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
  onMove: (usi: string) => void;
  onChangeCondition: (transitionId: number, condition: string) => void;
  onDeleteTransition: (transitionId: number) => void;
  onDeleteEdge: (firstSfen: string, transitionId: number) => void;
  onDeletePosition: () => void;
  onRename: (name: string) => void;
  onSaveMemo: (memo: string) => void;
  onMerge: (boardId: string) => void;
  onSplit: (boardId: string) => void;
}

type ResearchTab = 'moves' | 'graph' | 'ai' | 'similar' | 'memo';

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
    onMove,
    onChangeCondition,
    onDeleteTransition,
    onDeleteEdge,
    onDeletePosition,
    onRename,
    onSaveMemo,
    onMerge,
    onSplit,
  } = props;
  const isWide = useMediaQuery('(min-width: 1024px)');
  const [tab, setTab] = useState<ResearchTab>('moves');
  // 狭い画面にしかないタブを開いたまま広げたときは、登録手に戻す
  const wideTab = tab === 'graph' || tab === 'memo' ? 'moves' : tab;
  const highlightedNodeIds =
    wideTab === 'similar' || tab === 'similar'
      ? new Set(shape.similar.flatMap((s) => tree.boardsById.get(s.boardId)?.nodeId ?? []))
      : undefined;
  const scores = Object.fromEntries(analysis.lines.map((l) => [l.usi, l.score]));

  const shapeHeader = (
    <ShapeHeader
      sfen={view.sfen}
      name={shape.name}
      nameSuggestions={shape.nameSuggestions}
      isDraft={view.isDraft}
      canDelete={!shape.isRoot}
      isBusy={isBusy}
      similarCount={shape.similar.length}
      onRename={onRename}
      onDelete={onDeletePosition}
      onShowSimilar={() => setTab('similar')}
    />
  );
  const boardCard = (
    <BoardCard
      sfen={view.sfen}
      legalMoves={view.legalMoves}
      lastMoveUsi={view.lastMoveUsi}
      size={isWide ? 'lg' : 'md'}
      disabled={isBusy}
      canBack={view.ply > 0}
      canForward={view.moves.length > 0}
      onMove={onMove}
      onFirst={onFirst}
      onBack={onBack}
      onForward={onForward}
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
      depth={analysis.depth}
      lines={analysis.lines}
      engine={analysis.engine}
      onEngineChange={analysis.onEngineChange}
      lineCount={analysis.lineCount}
      onLineCountChange={analysis.onLineCountChange}
      registeredUsis={view.moves.map((m) => m.usi)}
      disabled={isBusy}
      onPlay={onMove}
    />
  );
  const memo = <ResearchMemoPanel key={`${view.sfen}-${shape.memo}`} memo={shape.memo} isBusy={isBusy} onSave={onSaveMemo} />;
  const hasRelated = shape.similar.length > 0 || shape.members.length > 1;
  const similarEmptyText = !shape.isNode ? '手順の途中（局面名を付けると表示）' : shape.isInspecting ? '読み込み中...' : '類似局面なし';
  const similar = hasRelated ? (
    <div className="flex flex-col gap-4">
      <SimilarBoardsPanel plain currentSfen={view.sfen} similar={shape.similar} isBusy={isBusy} onView={onNavigateBoard} onMerge={onMerge} />
      <ShapeMembersPanel plain currentSfen={view.sfen} members={shape.members} isBusy={isBusy} onView={onNavigateBoard} onSplit={onSplit} />
    </div>
  ) : (
    <p className="text-sm text-brand-secondary-text">{similarEmptyText}</p>
  );
  const movesTabLabel = view.moves.length > 0 ? `登録手 ${view.moves.length}` : '登録手';
  const similarTabLabel = shape.similar.length > 0 ? `類似局面 ${shape.similar.length}` : '類似局面';
  const nextMoveTabs = (
    <Card className="min-h-0 flex-1">
      <Tabs value={wideTab} onValueChange={(v) => setTab(v as ResearchTab)} className="flex min-h-0 flex-1 flex-col gap-2">
        <TabsList className={`${tabListClass} grid-cols-3`}>
          <TabsTrigger value="moves" className={tabTriggerClass}>
            {movesTabLabel}
          </TabsTrigger>
          <TabsTrigger value="ai" className={tabTriggerClass}>
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            AI候補手
          </TabsTrigger>
          <TabsTrigger value="similar" className={tabTriggerClass}>
            {similarTabLabel}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="moves" className="mt-0 flex min-h-0 flex-1 flex-col">
          {nextMoves}
        </TabsContent>
        <TabsContent value="ai" className="mt-0 min-h-0 flex-1 overflow-y-auto">
          {engine}
        </TabsContent>
        <TabsContent value="similar" className="mt-0 min-h-0 flex-1 overflow-y-auto">
          {similar}
        </TabsContent>
      </Tabs>
    </Card>
  );

  const header = (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <nav aria-label="パンくずリスト" className="flex items-center gap-1 text-xs text-brand-secondary-text">
          <Link href="/playbooks" className="hover:text-brand-primary-dark">
            マイ定跡
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>研究盤</span>
        </nav>
        <h1 className="truncate text-xl font-bold text-brand-text lg:text-2xl">{playbookName}</h1>
      </div>
      <div className="flex items-center gap-2">
        {draft.count > 0 && (
          <>
            <span
              className="flex h-8 items-center gap-1.5 rounded-full border border-dashed border-brand-secondary-text px-3 text-xs text-brand-secondary-text"
              aria-live="polite"
            >
              未保存の変更
              <b className="text-brand-text">{draft.count}手</b>
            </span>
            <Button variant="outline" size="sm" disabled={draft.isSaving} onClick={draft.onDiscard}>
              <Undo2 aria-hidden="true" />
              破棄
            </Button>
          </>
        )}
        <Button size="sm" disabled={draft.count === 0 || draft.isSaving} onClick={draft.onSave}>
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
          <TabsList className={`${tabListClass} grid-cols-5`}>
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
          </TabsList>
          <TabsContent value="moves" className="mt-0">
            <Card>{nextMoves}</Card>
          </TabsContent>
          <TabsContent value="graph" className="mt-0">
            <Card>
              <PlaybookGraph tree={tree} currentSfen={view.sfen} onSelect={onNavigate} onDeleteEdge={onDeleteEdge} className="h-[60dvh]" />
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
        </Tabs>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-2 px-4 py-3">
      {header}
      {errorMessage && <ErrorAlert message={errorMessage} />}
      {/* グラフと手のタブは中身の高さを行に持ち込まず、盤の列の高さに下端を揃える */}
      <div className="grid grid-cols-[minmax(320px,420px)_auto_minmax(340px,1fr)] gap-x-3 gap-y-2">
        <div className="relative">
          <Card className="absolute inset-0">
            <h2 className="flex items-center gap-2 px-1 text-sm font-bold text-brand-text">
              <Network className="h-4 w-4 text-brand-primary-dark" aria-hidden="true" />
              定跡グラフ
            </h2>
            <PlaybookGraph
              tree={tree}
              currentSfen={view.sfen}
              highlightedNodeIds={highlightedNodeIds}
              onSelect={onNavigate}
              onDeleteEdge={onDeleteEdge}
              className="min-h-0 flex-1"
            />
            <GraphLegend />
          </Card>
        </div>
        <div className="flex flex-col gap-2">
          {shapeHeader}
          {boardCard}
        </div>
        <div className="relative min-w-0">
          <div className="absolute inset-0 flex flex-col gap-2">
            {nextMoveTabs}
            {memo}
          </div>
        </div>
      </div>
    </div>
  );
}
