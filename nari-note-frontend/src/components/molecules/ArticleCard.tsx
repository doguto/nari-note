import Link from 'next/link';
import { Heart } from 'lucide-react';
import { UserAvatarLink } from '@/components/molecules';
import type { ArticleThumbnailDto } from '@/lib/api/types';

interface ArticleCardProps {
  id: string;
  title: string;
  author: string;
  authorId: string;
  userIconImageUrl?: string;
  tags: string[];
  likeCount: number;
  date: string;
  showAuthor?: boolean;
}

export function toArticleCardProps(article: ArticleThumbnailDto): ArticleCardProps {
  return {
    id: article.id,
    title: article.title,
    author: article.authorName,
    authorId: article.authorId,
    userIconImageUrl: article.userIconImageUrl,
    tags: article.tags,
    likeCount: article.likeCount,
    date: new Date(article.publishedAt ?? article.updatedAt).toLocaleDateString('ja-JP'),
  };
}

export function ArticleCard({
  id,
  title,
  author,
  authorId,
  userIconImageUrl,
  tags,
  likeCount,
  date,
  showAuthor = true,
}: ArticleCardProps) {
  return (
    <div className="relative bg-white rounded-lg p-5 border border-gray-200 hover:shadow-lg hover:border-brand-primary/30 transition-all duration-200">
      <Link
        href={`/articles/${id}`}
        className="absolute inset-0"
        aria-label={title}
      />
      <div className="flex flex-col gap-3">
        <h3 className="text-lg font-bold text-gray-800">{title}</h3>
        {showAuthor && (
          <UserAvatarLink userId={authorId} username={author} userIconImageUrl={userIconImageUrl} size="sm" />
        )}
        <div className='flex gap-2 flex-wrap'>
          {
            tags.map((tag) => (
              <span key={tag} className="bg-brand-primary/10 text-brand-primary rounded-full px-3 py-1 text-xs font-medium">
                #{tag}
              </span>
            ))
          }
        </div>
        <div className="flex gap-4 text-sm text-gray-500 items-center">
          <span className="flex items-center gap-1">
            <Heart className="w-4 h-4" />
            {likeCount}
          </span>
          <span>{date}</span>
        </div>
      </div>
    </div>
  );
}
