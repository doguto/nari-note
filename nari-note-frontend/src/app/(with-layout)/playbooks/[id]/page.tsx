import type { Metadata } from 'next';
import { AuthGuard, VerifiedEmailGuard } from '@/features/global/organisms';
import { PlaybookResearchPage } from '@/features/playbook/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  title: '研究盤',
  robots: NO_INDEX_ROBOTS,
};

export default async function PlaybookResearchPageRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <AuthGuard redirectPath={`/playbooks/${id}`}>
      <VerifiedEmailGuard>
        <PlaybookResearchPage playbookId={id} />
      </VerifiedEmailGuard>
    </AuthGuard>
  );
}
