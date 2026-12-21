'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { playbooksApi } from '@/lib/api';
import { pathTo, type PlaybookTree } from '../utils';
import type { ResearchDraft } from './useResearchDraft';

interface UseSaveResearchDraftOptions {
  playbookId: string;
  tree: PlaybookTree | null;
  draft: ResearchDraft;
  refetchPlaybook: () => Promise<unknown>;
  onError: () => void;
}

// 生成された useSavePlaybook は onSuccess を待たないので、取得し直すまで保存中のままにできるよう useMutation を直接使う
export function useSaveResearchDraft({ playbookId, tree, draft, refetchPlaybook, onError }: UseSaveResearchDraftOptions) {
  const queryClient = useQueryClient();
  return useMutation({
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
      await refetchPlaybook();
      draft.clear();
    },
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['playbooks'] }),
  });
}
