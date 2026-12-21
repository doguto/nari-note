'use client';

import { useState, useRef, useEffect, useLayoutEffect, useMemo, KeyboardEvent, ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { CharacterCounter } from '@/components/ui';
import { NarinoteMarkdown } from '@/components/molecules';
import { CheckCircle, Pencil } from 'lucide-react';
import { useMarkdownImageUpload } from '../hooks';
import {
  type EmbedBlock,
  type EmbedBlockRange,
  type EmbedLang,
  type MarkdownCommand,
  caretCoordinates,
  embedBlockText,
  findEmbedBlocks,
  MARKDOWN_COMMANDS,
  matchesCommand,
} from '../utils';
import { MarkdownCommandMenu } from './MarkdownCommandMenu';

const PREVIEW_PLACEHOLDER = '*プレビューがここに表示されます*';
const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  maxCharacters?: number;
  placeholder?: string;
  onKifuEmbed?: (insertKifuFn: (name: string, move: number) => void, insertBODFn: (bod: string) => void) => void;
  onBoardEditor?: (insertFn: (bod: string) => void) => void;
  onEditEmbed?: (block: EmbedBlock, replaceFn: (lang: EmbedLang, content: string) => void) => void;
  onImageUpload?: (file: File) => Promise<string>;
  kifuList?: Array<{ name: string; kifuText: string }>;
}

export function MarkdownEditor({
  value,
  onChange,
  maxCharacters = 65535,
  placeholder = '本文を入力してください... 「/」でコマンドメニューを開きます',
  onKifuEmbed,
  onBoardEditor,
  onEditEmbed,
  onImageUpload,
  kifuList = [],
}: MarkdownEditorProps) {
  const [showCommands, setShowCommands] = useState(false);
  const [commandFilter, setCommandFilter] = useState('');
  const [selectedCommandIndex, setSelectedCommandIndex] = useState(0);
  const [commandMenuPosition, setCommandMenuPosition] = useState({ top: 0, left: 0 });
  const [mobileShowPreview, setMobileShowPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const valueRef = useRef(value);
  const {
    error: imageUploadError,
    inputRef: imageInputRef,
    pickImages,
    handleInputChange: handleImageInputChange,
    handlePaste,
    handleDragOver,
    handleDrop,
  } = useMarkdownImageUpload({ textareaRef, valueRef, onChange, onImageUpload });

  useLayoutEffect(() => {
    valueRef.current = value;
  }, [value]);

  const embedBlocks = useMemo(() => (onEditEmbed ? findEmbedBlocks(value) : []), [value, onEditEmbed]);

  const characterCount = value.length;
  const isOverLimit = characterCount > maxCharacters;

  const filteredCommands = MARKDOWN_COMMANDS.filter((cmd) => {
    if (cmd.type === 'kifu' && !onKifuEmbed) return false;
    if (cmd.type === 'board-editor' && !onBoardEditor) return false;
    if (cmd.type === 'image' && !onImageUpload) return false;
    return matchesCommand(cmd, commandFilter);
  });

  const syncPreviewScroll = () => {
    const textarea = textareaRef.current;
    const preview = previewRef.current;
    if (!textarea || !preview) return;
    const scrollableHeight = textarea.scrollHeight - textarea.clientHeight;
    if (scrollableHeight <= 0) return;
    const ratio = textarea.scrollTop / scrollableHeight;
    preview.scrollTop = ratio * (preview.scrollHeight - preview.clientHeight);
  };

  // 編集ボタンのオーバーレイを textarea の折り返し幅・スクロール位置に合わせる
  const syncOverlay = () => {
    const textarea = textareaRef.current;
    const overlay = overlayRef.current;
    if (!textarea || !overlay) return;
    const scrollbarWidth = textarea.offsetWidth - textarea.clientWidth - textarea.clientLeft * 2;
    overlay.style.right = `${scrollbarWidth}px`;
    overlay.scrollTop = textarea.scrollTop;
  };

  useLayoutEffect(syncOverlay);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const observer = new ResizeObserver(syncOverlay);
    observer.observe(textarea);
    return () => observer.disconnect();
  }, []);

  const openEmbedEditor = (block: EmbedBlockRange) => {
    onEditEmbed?.(block, (lang, content) => {
      onChange(value.substring(0, block.start) + embedBlockText(lang, content) + value.substring(block.end));
    });
  };

  const renderEmbedOverlay = () => {
    const nodes: ReactNode[] = [];
    let cursor = 0;
    for (const block of embedBlocks) {
      nodes.push(value.substring(cursor, block.headerEnd));
      nodes.push(
        <span key={block.start} className="relative">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => openEmbedEditor(block)}
            aria-label={block.lang === 'kifu' ? '棋譜プレイヤーを編集' : '盤面を編集'}
            className="absolute left-2 top-1/2 -translate-y-1/2 h-6 w-6 pointer-events-auto text-gray-400 hover:text-gray-700"
          >
            <Pencil size={14} />
          </Button>
        </span>
      );
      cursor = block.headerEnd;
    }
    // 末尾の改行が潰れて行数がずれないよう幅ゼロの文字を足す
    nodes.push(value.substring(cursor) + '​');
    return nodes;
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    const cursorPos = e.target.selectionStart || 0;
    
    onChange(newValue);
    requestAnimationFrame(syncPreviewScroll);

    const textBeforeCursor = newValue.substring(0, cursorPos);
    const lastSlashIndex = textBeforeCursor.lastIndexOf('/');
    
    if (lastSlashIndex !== -1) {
      const textAfterSlash = textBeforeCursor.substring(lastSlashIndex + 1);
      const hasSpace = textAfterSlash.includes(' ') || textAfterSlash.includes('\n');
      
      if (!hasSpace && (lastSlashIndex === 0 || newValue[lastSlashIndex - 1] === '\n' || newValue[lastSlashIndex - 1] === ' ')) {
        if (textareaRef.current) {
          setCommandMenuPosition(caretCoordinates(textareaRef.current, lastSlashIndex));
        }
        setShowCommands(true);
        setCommandFilter(textAfterSlash);
        setSelectedCommandIndex(0);
      } else {
        setShowCommands(false);
      }
    } else {
      setShowCommands(false);
    }
  };

  const insertCommand = (command: MarkdownCommand) => {
    if (!textareaRef.current) return;

    const textarea = textareaRef.current;
    const cursorPos = textarea.selectionStart || 0;
    const textBeforeCursor = value.substring(0, cursorPos);
    const textAfterCursor = value.substring(cursorPos);
    const lastSlashIndex = textBeforeCursor.lastIndexOf('/');
    const beforeSlash = value.substring(0, lastSlashIndex);

    setShowCommands(false);
    setCommandFilter('');

    const insertEmbed = (lang: EmbedLang, content: string) => {
      const embedBlock = `\n${embedBlockText(lang, content)}\n`;
      onChange(beforeSlash + embedBlock + textAfterCursor);
      setTimeout(() => {
        const newCursorPos = beforeSlash.length + embedBlock.length;
        textarea.setSelectionRange(newCursorPos, newCursorPos);
        textarea.focus();
      }, 0);
    };

    if (command.type === 'kifu' && onKifuEmbed) {
      onKifuEmbed(
        (name, move) => insertEmbed('kifu', `${name}_${move}`),
        (bod) => insertEmbed('bod', bod),
      );
      return;
    }

    if (command.type === 'image' && onImageUpload) {
      const newValue = beforeSlash + textAfterCursor;
      valueRef.current = newValue;
      onChange(newValue);
      pickImages(beforeSlash.length);
      return;
    }

    if (command.type === 'board-editor' && onBoardEditor) {
      onBoardEditor((bod) => insertEmbed('bod', bod));
      return;
    }

    const newValue = beforeSlash + command.insert + textAfterCursor;
    onChange(newValue);

    setTimeout(() => {
      const newCursorPos = beforeSlash.length + command.insert.length;
      if (command.trigger === 'code') {
        const cursorPosInsideCodeBlock = beforeSlash.length + command.insert.indexOf('\n') + 1;
        textarea.setSelectionRange(cursorPosInsideCodeBlock, cursorPosInsideCodeBlock);
      } else {
        textarea.setSelectionRange(newCursorPos, newCursorPos);
      }
      textarea.focus();
    }, 0);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!showCommands) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedCommandIndex(prev => 
        prev < filteredCommands.length - 1 ? prev + 1 : prev
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedCommandIndex(prev => prev > 0 ? prev - 1 : prev);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredCommands[selectedCommandIndex]) {
        insertCommand(filteredCommands[selectedCommandIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setShowCommands(false);
    }
  };

  const handleTab = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab' && !showCommands) {
      e.preventDefault();
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const newValue = value.substring(0, start) + '  ' + value.substring(end);
      
      onChange(newValue);
      
      setTimeout(() => {
        textarea.setSelectionRange(start + 2, start + 2);
      }, 0);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor="markdown-editor">
          本文 <span className="text-danger-500">*</span>
        </Label>
        <CharacterCounter count={characterCount} max={maxCharacters} />
      </div>

      {imageUploadError && (
        <p className="text-sm text-danger-500">{imageUploadError}</p>
      )}

      {isOverLimit && (
        <p className="text-sm text-danger-500">
          文字数が上限を超えています。{maxCharacters.toLocaleString()}文字以内に収めてください。
        </p>
      )}

      <div className="flex md:hidden border border-gray-200 rounded-lg overflow-hidden mb-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => setMobileShowPreview(false)}
          className={`flex-1 py-2 h-auto rounded-none text-sm font-medium transition-colors ${
            !mobileShowPreview ? 'bg-blue-500 text-white hover:bg-blue-500 hover:text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
          }`}
        >
          エディタ
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setMobileShowPreview(true)}
          className={`flex-1 py-2 h-auto rounded-none text-sm font-medium transition-colors ${
            mobileShowPreview ? 'bg-blue-500 text-white hover:bg-blue-500 hover:text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
          }`}
        >
          プレビュー
        </Button>
      </div>

      <div className="md:grid md:grid-cols-2 md:gap-4 md:items-stretch">
        <div className={`relative flex flex-col ${mobileShowPreview ? 'hidden md:flex' : ''}`}>
          <div className="relative flex-1 flex flex-col">
            <textarea
              ref={textareaRef}
              id="markdown-editor"
              value={value}
              onChange={handleChange}
              onScroll={() => {
                syncPreviewScroll();
                syncOverlay();
              }}
              onKeyDown={(e) => {
                handleKeyDown(e);
                handleTab(e);
              }}
              onPaste={handlePaste}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              placeholder={placeholder}
              className="w-full flex-1 min-h-[70vh] p-4 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white font-mono text-sm resize-y"
            />

            {onImageUpload && (
              <input
                ref={imageInputRef}
                type="file"
                accept={IMAGE_ACCEPT}
                multiple
                onChange={handleImageInputChange}
                className="hidden"
              />
            )}

            {embedBlocks.length > 0 && (
              <div
                ref={overlayRef}
                className="absolute inset-0 overflow-hidden pointer-events-none p-4 border border-transparent font-mono text-sm whitespace-pre-wrap break-words text-transparent"
              >
                {renderEmbedOverlay()}
              </div>
            )}
          </div>

          {showCommands && filteredCommands.length > 0 && (
            <MarkdownCommandMenu
              commands={filteredCommands}
              selectedIndex={selectedCommandIndex}
              position={commandMenuPosition}
              onSelect={insertCommand}
            />
          )}
        </div>

        <div
          ref={previewRef}
          className={`border border-gray-300 rounded-lg p-4 bg-white overflow-y-auto min-h-[70vh] ${
            mobileShowPreview ? '' : 'hidden md:block'
          }`}
        >
          <div className="prose prose-sm max-w-none">
            <NarinoteMarkdown content={value || PREVIEW_PLACEHOLDER} kifuList={kifuList} />
          </div>
        </div>
      </div>

      <p className="text-xs text-gray-500 inline-block">
        <CheckCircle size={16} /> Markdown記法を直接入力できます（例: <code className="bg-gray-100 px-1 rounded">## 見出し</code>）。
        または <code className="bg-gray-100 px-1 rounded">/</code> を入力してコマンドメニューを開いてください。
        {onImageUpload && '画像は貼り付けやドラッグ&ドロップでも挿入できます。'}
      </p>
    </div>
  );
}
