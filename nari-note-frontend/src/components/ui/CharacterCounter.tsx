interface CharacterCounterProps {
  count: number;
  max: number;
}

export function CharacterCounter({ count, max }: CharacterCounterProps) {
  const isOverLimit = count > max;
  
  return (
    <span className={`text-sm ${isOverLimit ? 'text-danger-500 font-bold' : 'text-gray-600'}`}>
      {count.toLocaleString()} / {max.toLocaleString()} 文字
    </span>
  );
}
