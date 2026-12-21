'use client';

import { type ChangeEvent, type ClipboardEvent, type DragEvent, type RefObject, useRef, useState } from 'react';

interface UseMarkdownImageUploadOptions {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  // アップロード完了時の差し替えは、アップロード中に編集された最新の本文に対して行う
  valueRef: RefObject<string>;
  onChange: (value: string) => void;
  onImageUpload?: (file: File) => Promise<string>;
}

const extractImageFiles = (files: FileList) => Array.from(files).filter((file) => file.type.startsWith('image/'));

export function useMarkdownImageUpload({ textareaRef, valueRef, onChange, onImageUpload }: UseMarkdownImageUploadOptions) {
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);
  const insertPositionRef = useRef(0);
  const uploadSeqRef = useRef(0);

  // アップロード完了まで仮の画像記法を置き、完了後に URL へ差し替える（アップロード中の編集で位置がずれないようにするため）
  const insertImages = (files: File[], position: number) => {
    if (!onImageUpload || files.length === 0) return;
    setError(undefined);

    const placeholders = files.map(() => `![アップロード中...](uploading:${++uploadSeqRef.current})`);
    const current = valueRef.current;
    const inserted = `\n${placeholders.join('\n')}\n`;
    const updateValue = (newValue: string) => {
      valueRef.current = newValue;
      onChange(newValue);
    };
    updateValue(current.substring(0, position) + inserted + current.substring(position));
    setTimeout(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      const newCursorPos = position + inserted.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
      textarea.focus();
    }, 0);

    files.forEach((file, i) => {
      const replacePlaceholder = (text: string) => {
        if (!valueRef.current.includes(placeholders[i])) return;
        updateValue(valueRef.current.replace(placeholders[i], text));
      };
      onImageUpload(file)
        .then((url) => replacePlaceholder(`![](${url})`))
        .catch((err: unknown) => {
          replacePlaceholder('');
          setError(err instanceof Error && err.message ? err.message : '画像のアップロードに失敗しました');
        });
    });
  };

  const pickImages = (position: number) => {
    insertPositionRef.current = position;
    inputRef.current?.click();
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? extractImageFiles(e.target.files) : [];
    e.target.value = '';
    insertImages(files, insertPositionRef.current);
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!onImageUpload) return;
    const files = extractImageFiles(e.clipboardData.files);
    if (files.length === 0) return;
    e.preventDefault();
    const textarea = e.currentTarget;
    const start = textarea.selectionStart;
    const current = valueRef.current;
    // 選択範囲は画像で置き換える
    valueRef.current = current.substring(0, start) + current.substring(textarea.selectionEnd);
    insertImages(files, start);
  };

  const handleDragOver = (e: DragEvent<HTMLTextAreaElement>) => {
    if (onImageUpload && e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
    }
  };

  const handleDrop = (e: DragEvent<HTMLTextAreaElement>) => {
    if (!onImageUpload) return;
    const files = extractImageFiles(e.dataTransfer.files);
    if (files.length === 0) return;
    e.preventDefault();
    insertImages(files, e.currentTarget.selectionStart);
  };

  return { error, inputRef, pickImages, handleInputChange, handlePaste, handleDragOver, handleDrop };
}
