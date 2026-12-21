'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

// next.config.ts の headers() で COOP / COEP を付けているページ（研究盤）
const ISOLATED_PATH = /^\/playbooks\/[^/]+\/?$/;
const RELOAD_KEY = 'nari-note:isolation-reload';

function reloadedFor(): string | null {
  try {
    return window.sessionStorage.getItem(RELOAD_KEY);
  } catch {
    return null;
  }
}

function markReloaded(pathname: string | null) {
  try {
    if (pathname === null) window.sessionStorage.removeItem(RELOAD_KEY);
    else window.sessionStorage.setItem(RELOAD_KEY, pathname);
  } catch {}
}

// COOP / COEP は文書を読み込んだときにだけ効くので、クライアント遷移で研究盤に入ったときと出たときは読み込み直す。
// 研究盤以外を分離したままにすると、記事の外部画像などが COEP で読み込めなくなる
export function CrossOriginIsolationReloader() {
  const pathname = usePathname();

  useEffect(() => {
    const wanted = ISOLATED_PATH.test(pathname);
    if (window.crossOriginIsolated === wanted) {
      markReloaded(null);
      return;
    }
    // ヘッダを付けても分離されないブラウザで、読み込み直しを繰り返さない
    if (reloadedFor() === pathname) return;
    markReloaded(pathname);
    window.location.reload();
  }, [pathname]);

  return null;
}
