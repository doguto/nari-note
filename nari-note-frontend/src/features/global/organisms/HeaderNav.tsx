'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const headerNavItems = [
  { href: '/', label: 'ホーム' },
  { href: '/search', label: '記事を探す' },
  { href: '/articles/new', label: '記事を投稿' },
  { href: '/courses/new', label: '講座を作成' },
  { href: '/playbooks', label: '研究' },
] as const;

export function isHeaderNavActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

export const headerNavLinkClass =
  'flex items-center transition-colors text-brand-primary-light hover:text-white data-[active=true]:text-white data-[active=true]:font-bold data-[active=true]:shadow-[inset_0_-3px_0_var(--color-brand-primary)]';


export function HeaderNav() {
  const pathname = usePathname();

  return (
    <nav
      className="hidden md:flex items-stretch h-full gap-1 text-sm font-medium tracking-[0.04em]"
      style={{ fontFamily: 'serif' }}
    >
      {headerNavItems.map((item) => {
        const isActive = isHeaderNavActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            data-active={isActive}
            className={`${headerNavLinkClass} px-[18px]`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
