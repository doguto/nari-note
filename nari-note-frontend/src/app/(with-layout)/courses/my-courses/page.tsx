import type { Metadata } from 'next';
import { AuthGuard } from '@/features/global/organisms';
import { MyCoursesPage } from '@/features/course/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default function MyCoursesPageRoute() {
  return (
    <AuthGuard redirectPath="/courses/my-courses">
      <MyCoursesPage />
    </AuthGuard>
  );
}
