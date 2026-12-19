import type { Metadata } from 'next';
import { AuthGuard } from '@/features/global/organisms';
import { WithdrawPage } from '@/features/settings/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default function SettingsWithdrawPage() {
  return (
    <AuthGuard redirectPath="/settings/account/withdraw">
      <WithdrawPage />
    </AuthGuard>
  );
}
