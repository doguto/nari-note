import Link from 'next/link';
import { Heart, BookOpen } from 'lucide-react';
import { UserAvatarLink } from '@/components/molecules';
import type { CourseDto } from '@/lib/api/types';

interface CourseCardProps {
  id: string;
  name: string;
  userId: string;
  userName: string;
  userIconImageUrl?: string;
  articleCount: number;
  likeCount: number;
  showAuthor?: boolean;
}

export function toCourseCardProps(course: CourseDto): CourseCardProps {
  return {
    id: course.id,
    name: course.name,
    userId: course.userId,
    userName: course.userName ?? '不明なユーザー',
    userIconImageUrl: course.userIconImageUrl,
    articleCount: course.articleIds.length,
    likeCount: course.likeCount,
  };
}

export function CourseCard({
  id,
  name,
  userId,
  userName,
  userIconImageUrl,
  articleCount,
  likeCount,
  showAuthor = true,
}: CourseCardProps) {
  return (
    <div className="relative bg-white rounded-lg p-5 border border-gray-200 hover:shadow-lg hover:border-brand-primary/30 transition-all duration-200">
      <Link
        href={`/courses/${id}`}
        className="absolute inset-0"
        aria-label={name}
      />
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <span className="bg-blue-50 text-blue-600 rounded px-2 py-0.5 text-xs font-medium" aria-label="コンテンツタイプ: 講座">
            講座
          </span>
          <h3 className="text-lg font-bold text-gray-800">{name}</h3>
        </div>
        {showAuthor && (
          <UserAvatarLink userId={userId} username={userName} userIconImageUrl={userIconImageUrl} size="sm" />
        )}
        <div className="flex gap-4 text-sm text-gray-500 items-center">
          <span className="flex items-center gap-1">
            <BookOpen className="w-4 h-4" />
            {articleCount}記事
          </span>
          <span className="flex items-center gap-1">
            <Heart className="w-4 h-4" />
            {likeCount}
          </span>
        </div>
      </div>
    </div>
  );
}
