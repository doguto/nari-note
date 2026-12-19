'use client';

import { useGetCourseContent, useToggleCourseLike } from '@/lib/api';
import { useRequireVerifiedEmail } from '@/lib/hooks';
import { LoadingSpinner, ErrorMessage } from '@/components/ui';
import { PageWithSidebar } from '@/features/global/organisms';
import { CourseDetailTemplate } from '../templates';

interface CourseDetailPageProps {
  courseId: string;
}

/**
 * CourseDetailPage - Page Component
 * 
 * 講座詳細ページのロジックを管理するコンポーネント
 * データフェッチング、状態管理、ビジネスロジックを担当
 */
export function CourseDetailPage({ courseId }: CourseDetailPageProps) {
  const { data, isLoading, error, refetch } = useGetCourseContent({ id: courseId });
  const course = data?.course;
  const { ensureVerifiedEmail } = useRequireVerifiedEmail();
  const { mutate: toggleCourseLike, isPending: isLikePending } = useToggleCourseLike();

  const handleLikeClick = () => {
    if (isLikePending) return;
    if (!ensureVerifiedEmail()) return;
    toggleCourseLike({ courseId });
  };

  if (isLoading) {
    return <LoadingSpinner text="講座を読み込み中..." />;
  }

  if (error) {
    return (
      <ErrorMessage 
        message="講座の取得に失敗しました" 
        onRetry={refetch}
      />
    );
  }

  if (!course) {
    return <ErrorMessage message="講座が見つかりません" />;
  }

  return (
    <PageWithSidebar wide>
      <CourseDetailTemplate
        course={course}
        isLiked={data?.isLiked || false}
        isLikePending={isLikePending}
        onLikeClick={handleLikeClick}
      />
    </PageWithSidebar>
  );
}
