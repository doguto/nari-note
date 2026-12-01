'use client';

import { type PointerEvent, type MouseEvent, useCallback, useEffect, useRef, useState } from 'react';

export interface PanZoomView {
  x: number;
  y: number;
  scale: number;
}

interface Point {
  x: number;
  y: number;
}

const MIN_SCALE = 0.25;
const MAX_SCALE = 2;
const DRAG_THRESHOLD = 4;

function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

function zoomAt(view: PanZoomView, anchor: Point, factor: number): PanZoomView {
  const scale = clampScale(view.scale * factor);
  const ratio = scale / view.scale;
  return { scale, x: anchor.x - (anchor.x - view.x) * ratio, y: anchor.y - (anchor.y - view.y) * ratio };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function usePanZoom() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<PanZoomView>({ x: 0, y: 0, scale: 1 });
  const [animating, setAnimating] = useState(false);
  const pointers = useRef(new Map<number, Point>());
  const dragStart = useRef<Point | null>(null);
  const panning = useRef(false);
  const dragged = useRef(false);
  const pinch = useRef<{ distance: number; mid: Point } | null>(null);

  const toLocal = useCallback((clientX: number, clientY: number): Point => {
    const rect = containerRef.current?.getBoundingClientRect();
    return rect ? { x: clientX - rect.left, y: clientY - rect.top } : { x: clientX, y: clientY };
  }, []);

  useEffect(() => {
    const box = containerRef.current;
    if (!box) return;
    // React の onWheel は passive で登録され preventDefault できないため、直接登録する
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setAnimating(false);
      const delta = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 16 : e.deltaY;
      const rect = box.getBoundingClientRect();
      setView((v) => zoomAt(v, { x: e.clientX - rect.left, y: e.clientY - rect.top }, Math.exp(-delta * 0.0015)));
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => box.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.current.set(e.pointerId, toLocal(e.clientX, e.clientY));
    if (pointers.current.size === 1) {
      dragStart.current = toLocal(e.clientX, e.clientY);
      dragged.current = false;
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: distance(a, b), mid: midpoint(a, b) };
      dragged.current = true;
    }
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const previous = pointers.current.get(e.pointerId);
    if (!previous) return;
    const point = toLocal(e.clientX, e.clientY);
    pointers.current.set(e.pointerId, point);

    if (pointers.current.size >= 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const next = { distance: distance(a, b), mid: midpoint(a, b) };
      const last = pinch.current;
      pinch.current = next;
      setAnimating(false);
      setView((v) => {
        const zoomed = zoomAt(v, last.mid, last.distance > 0 ? next.distance / last.distance : 1);
        return { ...zoomed, x: zoomed.x + next.mid.x - last.mid.x, y: zoomed.y + next.mid.y - last.mid.y };
      });
      return;
    }

    if (!panning.current) {
      if (!dragStart.current || distance(point, dragStart.current) < DRAG_THRESHOLD) return;
      // しきい値を超えるまで捕捉しないことで、手やノードのクリックをそのまま通す
      panning.current = true;
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setAnimating(false);
    }
    setView((v) => ({ ...v, x: v.x + point.x - previous.x, y: v.y + point.y - previous.y }));
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) {
      panning.current = false;
      dragStart.current = null;
      // pointerup の直後に来る click を握りつぶしてから解除する
      setTimeout(() => {
        dragged.current = false;
      }, 0);
    }
  };

  const onClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (!dragged.current) return;
    e.preventDefault();
    e.stopPropagation();
  };

  const centerOn = useCallback((target: Point, animate: boolean) => {
    const box = containerRef.current;
    if (!box) return;
    setAnimating(animate);
    setView((v) => ({ ...v, x: box.clientWidth / 2 - target.x * v.scale, y: box.clientHeight / 2 - target.y * v.scale }));
  }, []);

  const resetOn = useCallback((target: Point) => {
    const box = containerRef.current;
    if (!box) return;
    setAnimating(true);
    setView({ scale: 1, x: box.clientWidth / 2 - target.x, y: box.clientHeight / 2 - target.y });
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const box = containerRef.current;
    if (!box) return;
    setAnimating(true);
    setView((v) => zoomAt(v, { x: box.clientWidth / 2, y: box.clientHeight / 2 }, factor));
  }, []);

  const fit = useCallback((width: number, height: number) => {
    const box = containerRef.current;
    if (!box || width <= 0 || height <= 0) return;
    const scale = clampScale(Math.min(box.clientWidth / width, box.clientHeight / height, 1));
    setAnimating(true);
    setView({ scale, x: (box.clientWidth - width * scale) / 2, y: (box.clientHeight - height * scale) / 2 });
  }, []);

  return {
    containerRef,
    view,
    animating,
    centerOn,
    resetOn,
    zoomBy,
    fit,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onClickCapture,
    },
  };
}
