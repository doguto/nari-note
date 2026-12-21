import type { Metadata } from 'next';
import { AuthGuard } from '@/features/global/organisms';
import { PasswordEditPage } from '@/features/settings/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default function PasswordEditPageRoute() {
  return (
    <AuthGuard redirectPath="/settings/account/password">
      <PasswordEditPage />
    </AuthGuard>
  );
}
