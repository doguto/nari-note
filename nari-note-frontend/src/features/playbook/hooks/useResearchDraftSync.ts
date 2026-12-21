'use client';

import { useEffect } from 'react';
import { contains, type PlaybookTree } from '../utils';
import type { ResearchDraft } from './useResearchDraft';

export function useResearchDraftSync(tree: PlaybookTree | null, draft: ResearchDraft) {
  // 保存済みの手を消すと、その先に付けた手元の手はつながる先を失うので一緒に消す
  const { lines, removeFrom, dropJoinsOf, get } = draft;
  useEffect(() => {
    if (!tree) return;
    for (const line of lines) {
      if (!contains(tree, line.anchorSfen)) removeFrom(line.nodes[0].sfen);
    }
    dropJoinsOf((s) => !contains(tree, s) && !get(s));
  }, [tree, lines, removeFrom, dropJoinsOf, get]);

  useEffect(() => {
    if (draft.count === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft.count]);
}
