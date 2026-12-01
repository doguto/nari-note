'use client';

import 'dockview-react/dist/styles/dockview.css';
import './ResearchDock.css';
import { type ReactNode, type Ref, createContext, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import {
  type DockviewApi,
  type DockviewReadyEvent,
  type IDockviewPanelHeaderProps,
  type IDockviewPanelProps,
  DockviewDefaultTab,
  DockviewReact,
  themeLightSpaced,
} from 'dockview-react';
import { cn } from '@/lib/utils';

export type ResearchPanelId = 'graph' | 'board' | 'moves' | 'ai' | 'similar' | 'memo' | 'kifu';

export const RESEARCH_PANEL_IDS: readonly ResearchPanelId[] = ['graph', 'board', 'moves', 'ai', 'similar', 'memo', 'kifu'];

export interface ResearchDockHandle {
  show: (id: ResearchPanelId) => void;
  reset: () => void;
}

interface ResearchDockProps {
  panels: Record<ResearchPanelId, ReactNode>;
  titles: Record<ResearchPanelId, string>;
  ref?: Ref<ResearchDockHandle>;
  onVisibilityChange?: (visible: ReadonlySet<ResearchPanelId>) => void;
  className?: string;
}

const STORAGE_KEY = 'nari-note:research-layout';

const PanelsContext = createContext<Record<ResearchPanelId, ReactNode> | null>(null);

// dockview は登録した部品を作り直さないので、中身は Context から最新のものを読む
function PanelContent({ api }: IDockviewPanelProps) {
  const panels = useContext(PanelsContext);
  return <div className="flex h-full min-h-0 flex-col overflow-y-auto p-2.5">{panels?.[api.id as ResearchPanelId]}</div>;
}

// 閉じたパネルを開き直す手段が無いので、閉じられないようにする
function PanelTab(props: IDockviewPanelHeaderProps) {
  return <DockviewDefaultTab {...props} hideClose />;
}

const components = { panel: PanelContent };

function buildDefaultLayout(api: DockviewApi) {
  api.addPanel({ id: 'board', component: 'panel' });
  api.addPanel({ id: 'graph', component: 'panel', position: { referencePanel: 'board', direction: 'left' }, initialWidth: 400 });
  api.addPanel({ id: 'kifu', component: 'panel', position: { referencePanel: 'graph' }, inactive: true });
  api.addPanel({ id: 'moves', component: 'panel', position: { referencePanel: 'board', direction: 'right' }, initialWidth: 440 });
  api.addPanel({ id: 'ai', component: 'panel', position: { referencePanel: 'moves' }, inactive: true });
  api.addPanel({ id: 'similar', component: 'panel', position: { referencePanel: 'moves' }, inactive: true });
  api.addPanel({ id: 'memo', component: 'panel', position: { referencePanel: 'moves', direction: 'below' }, initialHeight: 220 });
}

// 保存したレイアウトに無いパネルがあれば、壊れているとみなして使わない
function restoreLayout(api: DockviewApi): boolean {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return false;
    api.fromJSON(JSON.parse(stored));
  } catch {
    return false;
  }
  return RESEARCH_PANEL_IDS.every((id) => api.getPanel(id));
}

function applyTitles(api: DockviewApi, titles: Record<ResearchPanelId, string>) {
  for (const id of RESEARCH_PANEL_IDS) {
    const panel = api.getPanel(id);
    if (panel && panel.title !== titles[id]) panel.api.setTitle(titles[id]);
  }
}

function saveLayout(api: DockviewApi) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(api.toJSON()));
  } catch {}
}

// パネルの配置・大きさ・タブのまとめ方を自由に変えられ、ブラウザに覚えておく
export function ResearchDock({ panels, titles, ref, onVisibilityChange, className }: ResearchDockProps) {
  const apiRef = useRef<DockviewApi | null>(null);
  const titlesRef = useRef(titles);
  const onVisibilityChangeRef = useRef(onVisibilityChange);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const visibleKeyRef = useRef('');

  const syncVisibility = (api: DockviewApi) => {
    const visible = RESEARCH_PANEL_IDS.filter((id) => api.getPanel(id)?.api.isVisible);
    const key = visible.join(',');
    if (key === visibleKeyRef.current) return;
    visibleKeyRef.current = key;
    onVisibilityChangeRef.current?.(new Set(visible));
  };

  const onReady = ({ api }: DockviewReadyEvent) => {
    apiRef.current = api;
    if (!restoreLayout(api)) {
      api.clear();
      buildDefaultLayout(api);
    }
    applyTitles(api, titlesRef.current);
    syncVisibility(api);
    // 境界のドラッグ中は変更が続けて届くので、止まってから保存する
    api.onDidLayoutChange(() => {
      syncVisibility(api);
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => saveLayout(api), 300);
    });
    api.onDidActivePanelChange(() => syncVisibility(api));
    // タブ列の空いた所を掴むとタブがまとめて動いてしまうので、タブは 1 つずつ動かす
    api.onWillDragGroup((event) => {
      if (event.group.api.location.type !== 'floating') event.nativeEvent.preventDefault();
    });
  };

  useLayoutEffect(() => {
    titlesRef.current = titles;
    onVisibilityChangeRef.current = onVisibilityChange;
    if (apiRef.current) applyTitles(apiRef.current, titles);
  });

  useEffect(() => () => clearTimeout(saveTimerRef.current), []);

  useImperativeHandle(ref, () => ({
    show: (id) => apiRef.current?.getPanel(id)?.api.setActive(),
    reset: () => {
      const api = apiRef.current;
      if (!api) return;
      api.clear();
      buildDefaultLayout(api);
      applyTitles(api, titlesRef.current);
      saveLayout(api);
    },
  }));

  return (
    <PanelsContext.Provider value={panels}>
      <div className={cn('research-dock', className)}>
        <DockviewReact
          theme={themeLightSpaced}
          components={components}
          defaultTabComponent={PanelTab}
          onReady={onReady}
        />
      </div>
    </PanelsContext.Provider>
  );
}
