import type { Metadata } from 'next';
import { AuthGuard, VerifiedEmailGuard } from '@/features/global/organisms';
import { ArticleFormPage } from '@/features/article/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default async function EditArticlePageRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <AuthGuard redirectPath={`/articles/${id}/edit`}>
      <VerifiedEmailGuard>
        <ArticleFormPage articleId={id} mode="edit" />
      </VerifiedEmailGuard>
    </AuthGuard>
  );
}
