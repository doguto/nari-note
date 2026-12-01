'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ErrorMessage, LoadingSpinner } from '@/components/ui';
import {
  playbooksApi,
  useDeletePlaybookNode,
  useDeletePlaybookTransition,
  useGetPlaybook,
  useInspectPlaybookBoard,
  useSplitPlaybookBoard,
  useUpdatePlaybookNode,
  useUpdatePlaybookTransition,
} from '@/lib/api';
import { useAnalysisDuration, useAnalysisEngine, useAnalysisLineCount } from '../hooks/useAnalysisSettings';
import { useKifuAnalysis } from '../hooks/useKifuAnalysis';
import { usePlaybookAnalysis } from '../hooks/usePlaybookAnalysis';
import { useResearchDraft } from '../hooks/useResearchDraft';
import type { KifuMoveState, ResearchMove } from '../organisms';
import { type ResearchShape, type ResearchView, PlaybookResearchTemplate } from '../templates';
import { withDraft } from '../utils/draftTree';
import { type Kifu, decodeKifuFile, readKifu } from '../utils/kifu';
import { buildPlaybookTree, contains, edgeThrough, pathTo } from '../utils/playbookTree';
import { destinationOf, legalMoves, moveLabel, play as playOn } from '../utils/shogiRules';

interface PlaybookResearchPageProps {
  playbookId: string;
}

interface PendingDelete {
  title: string;
  description: string;
  run: () => void;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

// 定跡の全体を 1 回取得し、手元で局面を行き来する。開くと常に開始局面から始まる
export function PlaybookResearchPage({ playbookId }: PlaybookResearchPageProps) {
  const [errorMessage, setErrorMessage] = useState<string>();
  const [selected, setSelected] = useState<{ sfen: string; index: number } | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const draft = useResearchDraft();
  const [engine, setEngine] = useAnalysisEngine();
  const [lineCount, setLineCount] = useAnalysisLineCount();
  const [duration, setDuration] = useAnalysisDuration();
  // 取り込んだ棋譜は保存せず、研究盤を閉じると消える
  const [kifu, setKifu] = useState<Kifu | null>(null);
  const [kifuPly, setKifuPly] = useState(0);
  const kifuPositions = useMemo(() => (kifu ? [kifu.startSfen, ...kifu.moves.map((m) => m.sfen)] : []), [kifu]);
  const kifuAnalysis = useKifuAnalysis(kifu, engine);

  const playbook = useGetPlaybook({ id: playbookId });
  const tree = useMemo(() => (playbook.data ? buildPlaybookTree(playbook.data) : null), [playbook.data]);
  const graphTree = useMemo(
    () => (tree ? withDraft(tree, draft.all, draft.shapes, draft.joins) : null),
    [tree, draft.all, draft.shapes, draft.joins],
  );

  const sfen = useMemo(() => {
    if (!tree) return null;
    if (current && (contains(tree, current) || draft.get(current) || kifuPositions.includes(current))) return current;
    return tree.rootSfen;
  }, [tree, current, draft, kifuPositions]);

  const isSaved = !!tree && !!sfen && contains(tree, sfen);
  const inspection = useInspectPlaybookBoard({ id: playbookId, sfen: sfen ?? '' }, { enabled: isSaved, staleTime: 30_000 });
  const analysis = usePlaybookAnalysis(kifuAnalysis.isRunning ? null : sfen, engine, lineCount, duration);

  const isFollowingKifu = !!sfen && kifuPositions[kifuPly] === sfen;
  const kifuRootIndex = tree ? kifuPositions.indexOf(tree.rootSfen) : -1;
  const isKifuOnly = !!tree && !!sfen && !contains(tree, sfen) && !draft.get(sfen) && kifuPositions.includes(sfen);
  const sfenKifuPly = isFollowingKifu ? kifuPly : sfen ? kifuPositions.indexOf(sfen) : -1;
  // 保存していない手は保存済みの局面からつながっていないと保存できないので、定跡の開始局面より後の棋譜の局面からだけ指せる
  const canBranch = !isKifuOnly || (kifuRootIndex >= 0 && sfenKifuPly >= kifuRootIndex);

  const navigate = (next: string) => {
    setErrorMessage(undefined);
    setCurrent(next);
  };
  const onError = (message: string) => () => setErrorMessage(message);
  const closeDialog = { onSettled: () => setPendingDelete(null) };

  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: async () => {
      if (!tree) return;
      await playbooksApi.savePlaybook({
        id: playbookId,
        lines: draft.lines.map((l) => ({
          usis: [...pathTo(tree, l.anchorSfen).map((p) => p.usi), ...l.nodes.map((n) => n.usi)],
        })),
        nodes: [...draft.shapes].map(([shapeSfen, fields]) => ({ sfen: shapeSfen, ...fields })),
        joins: draft.joins,
      });
    },
    // 保存した局面が定跡の取得し直しで現れるまで、下書きを残して盤を保つ
    onSuccess: async () => {
      await playbook.refetch();
      draft.clear();
    },
    onError: onError('保存できませんでした。'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['playbooks'] }),
  });
  const updateNode = useUpdatePlaybookNode({ onError: onError('保存できませんでした。') });
  const updateTransition = useUpdatePlaybookTransition({ onError: onError('保存できませんでした。') });
  const split = useSplitPlaybookBoard({ onError: onError('分けられませんでした。') });
  const deleteNode = useDeletePlaybookNode({ ...closeDialog, onError: onError('ノードを削除できませんでした。') });
  const deleteTransition = useDeletePlaybookTransition({ ...closeDialog, onError: onError('辺を削除できませんでした。') });

  // 保存済みの手を消すと、その先に付けた手元の手はつながる先を失うので一緒に消す
  const { lines: draftLines, removeFrom: removeDraft, dropJoinsOf, get: getDraft } = draft;
  useEffect(() => {
    if (!tree) return;
    for (const line of draftLines) {
      if (!contains(tree, line.anchorSfen)) removeDraft(line.nodes[0].sfen);
    }
    dropJoinsOf((s) => !contains(tree, s) && !getDraft(s));
  }, [tree, draftLines, removeDraft, dropJoinsOf, getDraft]);

  useEffect(() => {
    if (draft.count === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft.count]);

  const path = useMemo(() => {
    if (!tree || !sfen) return [];
    if (kifu && isFollowingKifu) {
      return kifu.moves.slice(0, kifuPly).map((m, i) => ({ sfen: kifuPositions[i], usi: m.usi, label: m.label }));
    }
    if (contains(tree, sfen)) return pathTo(tree, sfen);
    const line = draft.lineTo(sfen);
    if (!line) return [];
    return [...pathTo(tree, line.anchorSfen), ...line.nodes.map((n) => ({ sfen: n.parentSfen, usi: n.usi, label: n.label }))];
  }, [tree, sfen, draft, kifu, isFollowingKifu, kifuPly, kifuPositions]);

  const board = sfen ? tree?.boards.get(sfen) : undefined;
  const nodeId = board?.nodeId;

  const view = useMemo((): ResearchView | null => {
    if (!tree || !sfen) return null;
    const last = path[path.length - 1];
    const previousTo = last ? destinationOf(last.usi) : undefined;
    const suggestions = new Map((inspection.data?.conditionSuggestions ?? []).map((c) => [c.transitionId, c.suggestions]));
    // ノードでない局面では保存済みの手を出さない。辺を進むのは → キーで行う
    const saved: ResearchMove[] =
      nodeId !== undefined
        ? (tree.children.get(sfen) ?? []).map((m) => ({
            usi: m.usi,
            label: moveLabel(sfen, m.usi, previousTo),
            isDraft: false,
            transitionId: m.transition.id,
            condition: m.transition.condition,
            conditionSuggestions: suggestions.get(m.transition.id) ?? [],
          }))
        : [];
    const savedUsis = new Set((tree.children.get(sfen) ?? []).map((m) => m.usi));
    const drafts: ResearchMove[] = draft
      .childrenOf(sfen)
      .filter((n) => !savedUsis.has(n.usi))
      .map((n) => ({ usi: n.usi, label: n.label, isDraft: true, condition: '', conditionSuggestions: [] }));
    return {
      sfen,
      legalMoves: canBranch ? legalMoves(sfen) : [],
      lastMoveUsi: last?.usi,
      ply: path.length,
      moves: [...saved, ...drafts],
      isDraft: !contains(tree, sfen),
      canForward: saved.length + drafts.length > 0 || (isFollowingKifu && kifuPly < kifuPositions.length - 1),
    };
  }, [tree, sfen, nodeId, path, draft, inspection.data, canBranch, isFollowingKifu, kifuPly, kifuPositions]);

  // 保存していないノードへの追加も含めた、表示中の局面のノード
  const graphNodeId = sfen ? graphTree?.boards.get(sfen)?.nodeId : undefined;
  const graphNode = graphNodeId !== undefined ? graphTree?.nodes.get(graphNodeId) : undefined;
  const shape = useMemo((): ResearchShape => {
    if (!isSaved) {
      return {
        isNode: !!graphNode,
        isRoot: false,
        name: graphNode?.name ?? '',
        memo: graphNode?.memo ?? '',
        nameSuggestions: [],
        members: [],
        similar: [],
        isInspecting: false,
      };
    }
    const info = inspection.data?.boardId === board?.id ? inspection.data : undefined;
    return {
      isNode: nodeId !== undefined,
      isRoot: sfen === tree?.rootSfen,
      name: graphNode?.name ?? '',
      memo: graphNode?.memo ?? '',
      nameSuggestions: info?.nameSuggestions ?? [],
      members: info?.members ?? [],
      similar: info?.similar ?? [],
      isInspecting: !info && inspection.isFetching,
      boardId: board?.id,
    };
  }, [tree, sfen, board, nodeId, inspection.data, inspection.isFetching, isSaved, graphNode]);

  const selectedIndex = selected && selected.sfen === sfen ? selected.index : -1;

  const selectKifuPly = (ply: number) => {
    setKifuPly(ply);
    navigate(kifuPositions[ply]);
  };

  // 定跡の開始局面から棋譜の手を順にたどり、ツリーに無い局面を保存していない手として加える
  const addKifuLine = (toPly: number) => {
    if (!tree || !kifu || kifuRootIndex < 0) return;
    for (let ply = kifuRootIndex + 1; ply <= toPly; ply++) {
      const move = kifu.moves[ply - 1];
      if (!contains(tree, move.sfen)) {
        draft.add({ sfen: move.sfen, parentSfen: kifuPositions[ply - 1], usi: move.usi, label: move.label });
      }
    }
  };

  const play = (usi: string) => {
    if (!tree || !sfen || !view) return;
    setErrorMessage(undefined);
    if (isFollowingKifu && kifu?.moves[kifuPly]?.usi === usi) {
      selectKifuPly(kifuPly + 1);
      return;
    }
    if (isKifuOnly) {
      if (!canBranch) return;
      addKifuLine(sfenKifuPly);
    }
    const child = playOn(sfen, usi);
    if (!contains(tree, child)) {
      const previousTo = view.lastMoveUsi ? destinationOf(view.lastMoveUsi) : undefined;
      draft.add({ sfen: child, parentSfen: sfen, usi, label: moveLabel(sfen, usi, previousTo) });
    }
    navigate(child);
  };

  const goFirst = () => {
    if (isFollowingKifu) selectKifuPly(0);
    else if (tree) navigate(tree.rootSfen);
  };
  const goBack = () => {
    if (isFollowingKifu) {
      if (kifuPly > 0) selectKifuPly(kifuPly - 1);
      return;
    }
    const previous = path[path.length - 1];
    if (previous) navigate(previous.sfen);
  };
  // ノードでない局面では保存済みの手を一覧に出さないので、次の遷移で進む
  const goForward = () => {
    if (!tree || !sfen) return;
    if (isFollowingKifu && selectedIndex < 0 && kifuPly < kifuPositions.length - 1) {
      selectKifuPly(kifuPly + 1);
      return;
    }
    const move = view?.moves[selectedIndex] ?? tree.children.get(sfen)?.[0] ?? view?.moves[0];
    if (move) play(move.usi);
  };

  useEffect(() => {
    if (!view) return;
    const handler = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goForward();
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && view.moves.length > 0) {
        e.preventDefault();
        const count = view.moves.length;
        const step = e.key === 'ArrowDown' ? 1 : -1;
        const next = selectedIndex < 0 ? (step > 0 ? 0 : count - 1) : (selectedIndex + step + count) % count;
        setSelected({ sfen: view.sfen, index: next });
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  if (playbook.isLoading) return <LoadingSpinner text="定跡を読み込み中..." />;
  if (playbook.error || !tree || !sfen || !view || !playbook.data) {
    return <ErrorMessage message="定跡の取得に失敗しました" onRetry={() => playbook.refetch()} />;
  }

  const isBusy =
    save.isPending || updateNode.isPending || split.isPending || deleteNode.isPending || deleteTransition.isPending;
  // 保存していない局面の名前・メモは手元に置き、保存のときに送る
  const updateNodeHere = (fields: { name?: string; memo?: string }) => {
    if (isSaved) updateNode.mutate({ id: playbookId, sfen, ...fields });
    else draft.setShape(sfen, fields);
  };
  // 手元の手は確認なしで消す。表示中の局面が消えたら、消した手の手前に戻る
  const removeDraftFrom = (target: string) => {
    const node = draft.get(target);
    if (!node) return false;
    if (draft.removeFrom(target).has(sfen)) navigate(node.parentSfen);
    return true;
  };
  const loadKifu = (text: string) => {
    const result = readKifu(text);
    if ('error' in result) return result.error;
    setKifu(result.kifu);
    setKifuPly(0);
    navigate(result.kifu.startSfen);
    return undefined;
  };
  const moveStates = (kifu?.moves ?? []).map((m): KifuMoveState | undefined =>
    contains(tree, m.sfen) ? 'saved' : draft.get(m.sfen) ? 'draft' : undefined,
  );
  const deviationIndex = kifuRootIndex < 0 ? -1 : kifuPositions.findIndex((p, ply) => ply > kifuRootIndex && !contains(tree, p));
  const deviationPly = deviationIndex > 0 ? deviationIndex : undefined;
  const kifuAddBlockedReason =
    kifuRootIndex < 0
      ? '棋譜が定跡の開始局面を通らないため、定跡に追加できません。'
      : isFollowingKifu && kifuPly < kifuRootIndex
        ? '定跡の開始局面より前の局面です。'
        : undefined;
  const confirmDeleteTransition = (transitionId: number, title = 'この辺を削除しますか？') =>
    setPendingDelete({
      title,
      description: '辺の手順と、その先にしか無いノード・手順を削除します。この操作は取り消せません。',
      run: () => deleteTransition.mutate({ id: playbookId, transitionId }),
    });

  return (
    <>
      <PlaybookResearchTemplate
        playbookName={playbook.data.name}
        tree={graphTree ?? tree}
        view={view}
        shape={shape}
        draft={{
          moveCount: draft.moveCount,
          joinCount: draft.joins.length,
          isSaving: save.isPending,
          onSave: () => save.mutate(),
          onDiscard: () => {
            draft.clear();
            if (!contains(tree, sfen) && !kifuPositions.includes(sfen)) navigate(tree.rootSfen);
          },
        }}
        analysis={{
          ...analysis,
          isPaused: kifuAnalysis.isRunning,
          engine,
          onEngineChange: setEngine,
          lineCount,
          onLineCountChange: setLineCount,
          duration,
          onDurationChange: setDuration,
        }}
        isBusy={isBusy}
        errorMessage={errorMessage}
        selectedMoveIndex={selectedIndex}
        onSelectMove={(index) => setSelected({ sfen, index })}
        onNavigate={navigate}
        onNavigateBoard={(boardId) => {
          const target = tree.boardsById.get(boardId);
          if (target) navigate(target.sfen);
        }}
        onFirst={goFirst}
        onBack={goBack}
        onForward={goForward}
        onMove={play}
        onChangeCondition={(transitionId, condition) => updateTransition.mutate({ id: playbookId, transitionId, condition })}
        onDeleteTransition={confirmDeleteTransition}
        onDeleteEdge={(firstSfen, transitionId) => {
          if (!removeDraftFrom(firstSfen)) confirmDeleteTransition(transitionId, 'この手から先を削除しますか？');
        }}
        onDeletePosition={() => {
          if (removeDraftFrom(sfen)) return;
          if (nodeId !== undefined) {
            setPendingDelete({
              title: 'この局面から先を削除しますか？',
              description: 'このノードと、その先にしか無いノード・手順を削除します。この操作は取り消せません。',
              run: () => deleteNode.mutate({ id: playbookId, nodeId }),
            });
            return;
          }
          const transition = edgeThrough(tree, sfen);
          if (transition) confirmDeleteTransition(transition.id, 'この局面から先を削除しますか？');
        }}
        onRename={(name) => updateNodeHere({ name })}
        onSaveMemo={(memo) => updateNodeHere({ memo })}
        onMerge={(otherBoardId) => {
          const other = tree.boardsById.get(otherBoardId);
          if (other) draft.join(other.sfen, sfen);
        }}
        onMergeInto={(targetSfen) => draft.join(sfen, targetSfen)}
        onSplit={(boardId) => split.mutate({ id: playbookId, boardId })}
        kifu={{
          kifu,
          currentPly: isFollowingKifu ? kifuPly : null,
          moveStates,
          deviationPly,
          addBlockedReason: kifu ? kifuAddBlockedReason : undefined,
          analysis: {
            isAvailable: analysis.isAvailable,
            scores: kifuAnalysis.scores,
            qualities: kifuAnalysis.qualities,
            isRunning: kifuAnalysis.isRunning,
            hasError: kifuAnalysis.hasError,
            onStart: kifuAnalysis.start,
            onStop: kifuAnalysis.stop,
          },
          disabled: isBusy,
          onLoad: loadKifu,
          onLoadFile: async (file) => loadKifu(decodeKifuFile(await file.arrayBuffer())),
          onSelectPly: selectKifuPly,
          onAddToTree: () => addKifuLine(kifuPly),
          onClose: () => {
            setKifu(null);
            setKifuPly(0);
            if (isKifuOnly) navigate(tree.rootSfen);
          },
        }}
      />
      <Dialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pendingDelete?.title}</DialogTitle>
            <DialogDescription>{pendingDelete?.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>
              キャンセル
            </Button>
            <Button disabled={isBusy} className="bg-red-500 text-white hover:bg-red-600" onClick={() => pendingDelete?.run()}>
              削除する
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
