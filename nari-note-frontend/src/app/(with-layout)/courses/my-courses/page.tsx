import type { Metadata } from 'next';
import { AuthGuard } from '@/features/global/organisms';
import { MyCoursesListPage } from '@/features/course/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default function MyCoursesPage() {
  return (
    <AuthGuard redirectPath="/courses/my-courses">
      <MyCoursesListPage />
    </AuthGuard>
  );
}
