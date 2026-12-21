'use client';

import { useEffect } from 'react';

interface ResearchKeyboardHandlers {
  moveCount: number;
  onBack: () => void;
  onForward: () => void;
  onPreviousNode: () => void;
  onNextNode: () => void;
  onCycleMove: (step: 1 | -1) => void;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

export function useResearchKeyboard(handlers: ResearchKeyboardHandlers | null) {
  useEffect(() => {
    if (!handlers) return;
    const handler = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) handlers.onPreviousNode();
        else handlers.onBack();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) handlers.onNextNode();
        else handlers.onForward();
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && handlers.moveCount > 0) {
        e.preventDefault();
        handlers.onCycleMove(e.key === 'ArrowDown' ? 1 : -1);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });
}
