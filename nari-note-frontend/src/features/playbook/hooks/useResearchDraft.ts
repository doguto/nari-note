'use client';

import { useCallback, useMemo, useState } from 'react';
import type { PlaybookNodeSize } from '@/lib/api/types';
import { DEFAULT_NODE_SIZE } from '../utils/nodeSize';

export interface DraftNode {
  sfen: string;
  parentSfen: string;
  usi: string;
  label: string;
}

// 保存していない局面に付けた名前・メモ・サイズ。あればその局面はノードになる
export interface DraftShape {
  name: string;
  memo: string;
  size: PlaybookNodeSize;
}

// sfen の局面を、targetSfen の局面が属するノードに加える。isFlipped なら、sfen の局面を反転すると targetSfen の局面に似ている
export interface DraftJoin {
  sfen: string;
  targetSfen: string;
  isFlipped: boolean;
}

export interface DraftLine {
  // 手元の手順がつながる、保存済みの局面
  anchorSfen: string;
  nodes: DraftNode[];
}

// 研究中に指した手と、その局面に付けた名前・メモは保存するまで手元だけに置く。局面は SFEN で見分ける
export function useResearchDraft() {
  const [nodes, setNodes] = useState<Map<string, DraftNode>>(() => new Map());
  const [shapes, setShapes] = useState<Map<string, DraftShape>>(() => new Map());
  // 保存のときにこの順で加えるので、加えた先のノードごと別のノードに加わることもある
  const [joins, setJoins] = useState<DraftJoin[]>([]);

  const add = useCallback((node: DraftNode) => {
    setNodes((prev) => {
      if (prev.has(node.sfen)) return prev;
      const next = new Map(prev);
      next.set(node.sfen, node);
      return next;
    });
  }, []);

  const childrenOf = useCallback((sfen: string) => [...nodes.values()].filter((n) => n.parentSfen === sfen), [nodes]);

  // 局面から手元の手順をさかのぼり、最初の保存済み局面までの手を並べる
  const lineTo = useCallback(
    (sfen: string): DraftLine | null => {
      const chain: DraftNode[] = [];
      let node = nodes.get(sfen);
      while (node) {
        chain.unshift(node);
        const parent = nodes.get(node.parentSfen);
        if (!parent) return { anchorSfen: node.parentSfen, nodes: chain };
        node = parent;
      }
      return null;
    },
    [nodes],
  );

  const setShape = useCallback((sfen: string, fields: Partial<DraftShape>) => {
    setShapes((prev) => {
      const next = new Map(prev);
      const shape = { name: '', memo: '', size: DEFAULT_NODE_SIZE, ...prev.get(sfen), ...fields };
      // 保存済みのノードと同じく、名前もメモも消して小さくしたらノードをやめる
      const isCleared = shape.name.trim() === '' && shape.memo === '' && shape.size === DEFAULT_NODE_SIZE;
      if (isCleared) next.delete(sfen);
      else next.set(sfen, shape);
      return next;
    });
  }, []);

  const join = useCallback((sfen: string, targetSfen: string, isFlipped = false) => {
    setJoins((prev) => [...prev, { sfen, targetSfen, isFlipped }]);
  }, []);

  // 加えた局面か加えた先の局面が無くなった追加は捨てる
  const dropJoinsOf = useCallback((isGone: (sfen: string) => boolean) => {
    setJoins((prev) => {
      const next = prev.filter((j) => !isGone(j.sfen) && !isGone(j.targetSfen));
      return next.length === prev.length ? prev : next;
    });
  }, []);

  // 局面とその先の手元の手をまとめて消す。消した局面の SFEN を返す
  const removeFrom = useCallback(
    (sfen: string): Set<string> => {
      const removed = new Set<string>();
      const queue = nodes.has(sfen) ? [sfen] : [];
      while (queue.length > 0) {
        const current = queue.shift()!;
        removed.add(current);
        for (const n of nodes.values()) if (n.parentSfen === current) queue.push(n.sfen);
      }
      setNodes((prev) => new Map([...prev].filter(([key]) => !removed.has(key))));
      setShapes((prev) => new Map([...prev].filter(([key]) => !removed.has(key))));
      dropJoinsOf((s) => removed.has(s));
      return removed;
    },
    [nodes, dropJoinsOf],
  );

  const clear = useCallback(() => {
    setNodes(new Map());
    setShapes(new Map());
    setJoins([]);
  }, []);

  // 保存では、手元の木の葉ごとに、保存済みの局面からの手順として送る
  const lines = useMemo((): DraftLine[] => {
    const parents = new Set([...nodes.values()].map((n) => n.parentSfen));
    return [...nodes.values()]
      .filter((n) => !parents.has(n.sfen))
      .map((leaf) => lineTo(leaf.sfen))
      .filter((l): l is DraftLine => l !== null);
  }, [nodes, lineTo]);

  const all = useMemo(() => [...nodes.values()], [nodes]);
  const get = useCallback((sfen: string) => nodes.get(sfen), [nodes]);
  const shapeOf = useCallback((sfen: string) => shapes.get(sfen), [shapes]);

  return {
    count: nodes.size + joins.length,
    moveCount: nodes.size,
    all,
    add,
    get,
    childrenOf,
    lineTo,
    removeFrom,
    clear,
    lines,
    shapes,
    shapeOf,
    setShape,
    joins,
    join,
    dropJoinsOf,
  };
}
