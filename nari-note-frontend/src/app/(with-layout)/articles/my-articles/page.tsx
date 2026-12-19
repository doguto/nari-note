import type { Metadata } from 'next';
import { AuthGuard } from '@/features/global/organisms';
import { MyArticlesListPage } from '@/features/article/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default function MyArticlesPage() {
  return (
    <AuthGuard redirectPath="/articles/my-articles">
      <MyArticlesListPage />
    </AuthGuard>
  );
}
