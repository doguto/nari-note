import type { Metadata } from 'next';
import { AuthGuard } from '@/features/global/organisms';
import { MyArticlesPage } from '@/features/article/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default function MyArticlesPageRoute() {
  return (
    <AuthGuard redirectPath="/articles/my-articles">
      <MyArticlesPage />
    </AuthGuard>
  );
}
