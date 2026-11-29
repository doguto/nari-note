'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { headerNavItems, headerNavLinkClass, isHeaderNavActive } from './HeaderNav';


export function HeaderNavMobile() {
  const pathname = usePathname();

  return (
    <nav className="md:hidden overflow-x-auto border-t border-brand-text-dark" style={{ fontFamily: 'serif' }}>
      <div className="flex items-stretch h-[38px] w-max px-1.5 text-[13px] whitespace-nowrap">
        {headerNavItems.map((item) => {
          const isActive = isHeaderNavActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              data-active={isActive}
              className={`${headerNavLinkClass} px-3.5`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
