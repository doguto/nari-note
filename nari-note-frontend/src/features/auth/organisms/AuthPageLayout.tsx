import { ReactNode } from 'react';

interface AuthPageLayoutProps {
  children: ReactNode;
}

export function AuthPageLayout({ children }: AuthPageLayoutProps) {
  return (
    <div className="flex items-center justify-center py-12 px-4">
      {children}
    </div>
  );
}
