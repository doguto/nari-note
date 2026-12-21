'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import type { MarkdownCommand } from '../utils';

interface MarkdownCommandMenuProps {
  commands: MarkdownCommand[];
  selectedIndex: number;
  position: { top: number; left: number };
  onSelect: (command: MarkdownCommand) => void;
}

export function MarkdownCommandMenu({ commands, selectedIndex, position, onSelect }: MarkdownCommandMenuProps) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const selected = listRef.current?.children[selectedIndex] as HTMLElement | undefined;
    selected?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selectedIndex]);

  return (
    <div
      ref={listRef}
      className="absolute z-50 bg-white border border-gray-300 rounded-lg shadow-lg max-h-64 overflow-y-auto"
      style={{
        top: `${position.top}px`,
        left: `${position.left}px`,
        width: '80%',
      }}
    >
      {commands.map((cmd, index) => (
        <Button
          key={cmd.trigger}
          type="button"
          variant="ghost"
          onClick={() => onSelect(cmd)}
          className={`w-full h-auto text-left px-4 py-2 justify-start transition-colors ${
            index === selectedIndex ? 'bg-blue-50 hover:bg-blue-50' : 'hover:bg-gray-100'
          }`}
        >
          <div className="font-medium text-sm">{cmd.label}</div>
          <div className="text-xs text-gray-500">{cmd.description}</div>
        </Button>
      ))}
    </div>
  );
}
