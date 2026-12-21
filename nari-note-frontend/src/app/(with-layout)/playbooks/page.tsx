import type { Metadata } from 'next';
import { AuthGuard, VerifiedEmailGuard } from '@/features/global/organisms';
import { MyPlaybooksPage } from '@/features/playbook/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  title: 'マイ定跡',
  robots: NO_INDEX_ROBOTS,
};

export default function MyPlaybooksPageRoute() {
  return (
    <AuthGuard redirectPath="/playbooks">
      <VerifiedEmailGuard>
        <MyPlaybooksPage />
      </VerifiedEmailGuard>
    </AuthGuard>
  );
}
