'use client';

import { useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface PlaybookNameFieldProps {
  name: string;
  isBusy: boolean;
  onRename: (name: string) => void;
}

const nameTextClass = 'text-xl font-bold text-brand-text lg:text-2xl';

interface NameInputProps {
  name: string;
  onConfirm: (name: string | null) => void;
}

// 入力途中では送らず、Enter かフォーカスを外したときだけ確定する。空にしたときは元の名前に戻す
function NameInput({ name, onConfirm }: NameInputProps) {
  const [value, setValue] = useState(name);
  const finished = useRef(false);
  const finish = (next: string | null) => {
    if (finished.current) return;
    finished.current = true;
    onConfirm(next);
  };

  return (
    <>
      <label htmlFor="playbook-name" className="sr-only">
        定跡の名前
      </label>
      <input
        id="playbook-name"
        type="text"
        value={value}
        maxLength={100}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        className={`-ml-1.5 w-full min-w-0 rounded-md border border-brand-primary-dark bg-transparent px-1.5 focus:outline-none ${nameTextClass}`}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => finish(value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') finish(value);
          else if (e.key === 'Escape') finish(null);
        }}
      />
    </>
  );
}

export function PlaybookNameField({ name, isBusy, onRename }: PlaybookNameFieldProps) {
  const [isEditing, setIsEditing] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);

  const handleConfirm = (next: string | null) => {
    setIsEditing(false);
    // 入力欄が消えたあとにフォーカスが body へ落ちないよう、ペンのボタンへ戻す
    requestAnimationFrame(() => editButtonRef.current?.focus());
    const trimmed = next?.trim() ?? '';
    if (trimmed.length > 0 && trimmed !== name) onRename(trimmed);
  };

  return (
    <div className="flex min-w-0 items-center gap-1">
      {isEditing ? (
        <h1 className="min-w-0 flex-1">
          <NameInput name={name} onConfirm={handleConfirm} />
        </h1>
      ) : (
        <>
          <h1 className={`min-w-0 truncate ${nameTextClass}`}>{name}</h1>
          <Button
            ref={editButtonRef}
            variant="ghost"
            size="icon"
            aria-label="定跡の名前を変更"
            title="名前を変更"
            className="h-8 w-8 flex-none text-brand-secondary-text hover:text-brand-primary-dark"
            disabled={isBusy}
            onClick={() => setIsEditing(true)}
          >
            <Pencil className="h-4 w-4" />
          </Button>
        </>
      )}
    </div>
  );
}
