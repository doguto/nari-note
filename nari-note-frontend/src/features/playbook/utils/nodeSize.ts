import type { PlaybookNodeSize } from '@/lib/api/types';

export const DEFAULT_NODE_SIZE: PlaybookNodeSize = 'small';

export const NODE_SIZE_OPTIONS: readonly { value: PlaybookNodeSize; label: string }[] = [
  { value: 'small', label: '小' },
  { value: 'medium', label: '中' },
  { value: 'large', label: '大' },
];
