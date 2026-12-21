import type { Metadata } from 'next';
import { AuthGuard, VerifiedEmailGuard } from '@/features/global/organisms';
import { CourseFormPage } from '@/features/course/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default function NewCoursePageRoute() {
  return (
    <AuthGuard redirectPath='/courses/new'>
      <VerifiedEmailGuard>
        <CourseFormPage mode="create" />
      </VerifiedEmailGuard>
    </AuthGuard>
  );
}
