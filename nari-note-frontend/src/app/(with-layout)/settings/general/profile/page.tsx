import type { Metadata } from 'next';
import { AuthGuard } from '@/features/global/organisms';
import { ProfileEditPage } from '@/features/settings/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default function ProfileEditPageRoute() {
  return (
    <AuthGuard redirectPath="/settings/general/profile">
      <ProfileEditPage />
    </AuthGuard>
  );
}
