import { CourseContentDto } from '@/lib/api/types';
import { CourseDetailHeader, CourseArticleList } from '../organisms';

interface CourseDetailTemplateProps {
  course: CourseContentDto;
  isLiked: boolean;
  isLikePending: boolean;
  onLikeClick: () => void;
}


export function CourseDetailTemplate({ course, isLiked, isLikePending, onLikeClick }: CourseDetailTemplateProps) {
  return (
    <div>
      <CourseDetailHeader
        courseId={course.id}
        courseName={course.name || '無題の講座'}
        userId={course.userId || ''}
        userName={course.userName || '不明なユーザー'}
        userIconImageUrl={course.userIconImageUrl}
        likeCount={course.likeCount || 0}
        isLiked={isLiked}
        isLikePending={isLikePending}
        onLikeClick={onLikeClick}
        articleCount={course.articles?.length || 0}
        createdAt={course.createdAt}
      />
      
      <div className="bg-white rounded-lg shadow-lg p-6">
        <CourseArticleList articles={course.articles || []} />
      </div>
    </div>
  );
}
