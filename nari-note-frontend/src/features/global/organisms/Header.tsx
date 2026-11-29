'use client';

import { useAuth } from '@/lib/providers/AuthProvider';
import { useLogout } from '@/lib/api';
import { useIsMounted } from '@/lib/hooks';
import { HeaderLogo } from './HeaderLogo';
import { HeaderNav } from './HeaderNav';
import { HeaderNavMobile } from './HeaderNavMobile';
import { HeaderUserMenu } from './HeaderUserMenu';
import { HeaderAuthButtons } from './HeaderAuthButtons';


export function Header() {
  const isMounted = useIsMounted();
  const { userId, userName, userIconImageUrl, isLoggedIn, isLoading, refetch } = useAuth();
  const logoutMutation = useLogout({
    onSuccess: () => {
      refetch();
    },
  });

  const handleLogout = () => {
    logoutMutation.mutate();
  };

  return (
    <header className="bg-brand-text border-b border-brand-text-dark shadow-sm">
      <div className="w-full md:w-11/12 mx-auto pl-3 pr-1.5 md:px-4 h-[46px] md:h-[50px] flex items-center justify-between md:justify-center relative">
        <HeaderLogo />
        <HeaderNav />

        <div className="flex items-center gap-4 md:absolute md:right-4">
          {!isMounted || isLoading ? (
            <div className="w-24 h-6 bg-brand-text-dark rounded animate-pulse" />
          ) : isLoggedIn ? (
            <HeaderUserMenu
              userId={userId!}
              userName={userName!}
              userIconImageUrl={userIconImageUrl ?? undefined}
              onLogout={handleLogout}
              isLoggingOut={logoutMutation.isPending}
            />
          ) : (
            <HeaderAuthButtons />
          )}
        </div>
      </div>

      <HeaderNavMobile />
    </header>
  );
}
