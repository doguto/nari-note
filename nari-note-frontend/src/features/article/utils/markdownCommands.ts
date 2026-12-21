export interface MarkdownCommand {
  trigger: string;
  label: string;
  insert: string;
  description: string;
  type?: 'insert' | 'kifu' | 'board-editor' | 'image';
}

export const MARKDOWN_COMMANDS: MarkdownCommand[] = [
  { trigger: 'board-editor', label: '盤面エディタ', insert: '', description: '盤面を自由に編集して挿入', type: 'board-editor' },
  { trigger: 'kifu', label: '棋譜盤面', insert: '', description: '棋譜から盤面を埋め込む', type: 'kifu' },
  { trigger: 'image', label: '画像', insert: '', description: '画像をアップロードして挿入', type: 'image' },
  { trigger: 'h1', label: '# 見出し1', insert: '# ', description: '大見出しを挿入' },
  { trigger: 'h2', label: '## 見出し2', insert: '## ', description: '中見出しを挿入' },
  { trigger: 'h3', label: '### 見出し3', insert: '### ', description: '小見出しを挿入' },
  { trigger: 'ul', label: '- 箇条書き', insert: '- ', description: '箇条書きリストを挿入' },
  { trigger: 'ol', label: '1. 番号付き', insert: '1. ', description: '番号付きリストを挿入' },
  { trigger: 'code', label: '``` コード', insert: '```\n\n```', description: 'コードブロックを挿入' },
  { trigger: 'quote', label: '> 引用', insert: '> ', description: '引用ブロックを挿入' },
  { trigger: 'hr', label: '--- 水平線', insert: '\n---\n', description: '水平線を挿入' },
];

export function matchesCommand(command: MarkdownCommand, filter: string): boolean {
  const query = filter.toLowerCase();
  return [command.trigger, command.label, command.description].some((text) => text.toLowerCase().includes(query));
}

// textarea 内の文字位置を、textarea の左上からの座標にする。コマンドメニューをその文字の下に出すのに使う
export function caretCoordinates(textarea: HTMLTextAreaElement, position: number): { top: number; left: number } {
  const lines = textarea.value.substring(0, position).split('\n');
  const style = window.getComputedStyle(textarea);

  const measure = document.createElement('span');
  measure.style.font = style.font;
  measure.style.whiteSpace = 'pre';
  measure.style.visibility = 'hidden';
  measure.style.position = 'absolute';
  measure.textContent = lines[lines.length - 1];
  document.body.appendChild(measure);
  const textWidth = measure.offsetWidth;
  document.body.removeChild(measure);

  const lineHeight = parseInt(style.lineHeight) || 20;
  const paddingLeft = parseInt(style.paddingLeft) || 0;
  const paddingTop = parseInt(style.paddingTop) || 0;
  return {
    top: paddingTop + lines.length * lineHeight,
    left: paddingLeft + textWidth,
  };
}
