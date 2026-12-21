import type { Metadata } from 'next';
import { AuthGuard, VerifiedEmailGuard } from '@/features/global/organisms';
import { ArticleFormPage } from '@/features/article/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default async function NewArticlePageRoute({
  searchParams,
}: {
  searchParams: Promise<{ courseId?: string }>;
}) {
  const { courseId } = await searchParams;

  return (
    <AuthGuard redirectPath='/articles/new'>
      <VerifiedEmailGuard>
        <ArticleFormPage courseId={courseId} />
      </VerifiedEmailGuard>
    </AuthGuard>
  );
}
