import type { Metadata } from 'next';
import { AuthGuard, VerifiedEmailGuard } from '@/features/global/organisms';
import { CourseFormPage } from '@/features/course/pages';
import { NO_INDEX_ROBOTS } from '@/lib/metadata';

export const metadata: Metadata = {
  robots: NO_INDEX_ROBOTS,
};

export default async function EditCoursePageRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <AuthGuard redirectPath={`/courses/${id}/edit`}>
      <VerifiedEmailGuard>
        <CourseFormPage mode="edit" courseId={id} />
      </VerifiedEmailGuard>
    </AuthGuard>
  );
}
