'use client';

import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

interface ScaleToFitProps {
  maxScale?: number;
  className?: string;
  children: ReactNode;
}

// 中身を元の縦横比のまま、枠に収まる最大の大きさに拡縮して中央に置く
export function ScaleToFit({ maxScale = 2, className, children }: ScaleToFitProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    // offsetWidth / offsetHeight は transform の影響を受けないので、拡縮前の大きさが取れる
    const update = () => {
      if (inner.offsetWidth === 0 || inner.offsetHeight === 0) return;
      setScale(Math.min(outer.clientWidth / inner.offsetWidth, outer.clientHeight / inner.offsetHeight, maxScale));
    };
    const observer = new ResizeObserver(update);
    observer.observe(outer);
    observer.observe(inner);
    update();
    return () => observer.disconnect();
  }, [maxScale]);

  return (
    <div ref={outerRef} className={cn('relative min-h-0 min-w-0 overflow-hidden', className)}>
      <div
        ref={innerRef}
        className="absolute left-1/2 top-1/2 w-max"
        style={{ transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}
