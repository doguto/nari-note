import { ReactNode } from 'react';
import { ArticleCard, toArticleCardProps } from '@/components/molecules';
import { EmptyState, LoadingSpinner, ErrorMessage } from '@/components/ui';
import type { ArticleThumbnailDto } from '@/lib/api/types';

interface ArticleListProps {
  articles?: ArticleThumbnailDto[];
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  emptyMessage?: string;
  emptyIcon?: ReactNode;
  emptyVariant?: 'default' | 'panel';
  showAuthor?: boolean;
}

export function ArticleList({
  articles,
  isLoading,
  error,
  onRetry,
  emptyMessage = 'まだ記事がありません',
  emptyIcon,
  emptyVariant = 'default',
  showAuthor = true,
}: ArticleListProps) {
  if (isLoading) {
    return <LoadingSpinner text="記事を読み込み中..." />;
  }

  if (error) {
    return (
      <ErrorMessage
        message="記事の取得に失敗しました"
        onRetry={onRetry}
      />
    );
  }

  if (!articles || articles.length === 0) {
    return <EmptyState variant={emptyVariant} title={emptyMessage} icon={emptyIcon} />;
  }

  return (
    <div className="space-y-4">
      {articles.map((article) => (
        <ArticleCard key={article.id} {...toArticleCardProps(article)} showAuthor={showAuthor} />
      ))}
    </div>
  );
}
