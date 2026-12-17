'use client';

import { useState } from 'react';

interface PlaybookNameFieldProps {
  name: string;
  isBusy: boolean;
  onRename: (name: string) => void;
}

// 入力途中では送らず、Enter かフォーカスを外したときだけ送る。空にしたときは元の名前に戻す
function NameInput({ name, isBusy, onRename }: PlaybookNameFieldProps) {
  const [value, setValue] = useState(name);
  const confirm = () => {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      setValue(name);
      return;
    }
    if (trimmed !== name && !isBusy) onRename(trimmed);
  };

  return (
    <h1 className="min-w-0">
      <label htmlFor="playbook-name" className="sr-only">
        定跡の名前
      </label>
      <input
        id="playbook-name"
        type="text"
        value={value}
        maxLength={100}
        className="-ml-1.5 w-full min-w-0 truncate rounded-md border border-transparent bg-transparent px-1.5 text-xl font-bold text-brand-text hover:border-brand-border focus:border-brand-primary-dark focus:outline-none lg:text-2xl"
        onChange={(e) => setValue(e.target.value)}
        onBlur={confirm}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') e.currentTarget.blur();
          else if (e.key === 'Escape') {
            setValue(name);
            e.currentTarget.blur();
          }
        }}
      />
    </h1>
  );
}

export function PlaybookNameField(props: PlaybookNameFieldProps) {
  // 保存後に取得し直した名前で入力欄を作り直す
  return <NameInput key={props.name} {...props} />;
}
