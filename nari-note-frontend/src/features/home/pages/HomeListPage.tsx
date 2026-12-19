'use client';

import { useState } from 'react';
import { useGetArticles, useGetCourses } from '@/lib/api';
import { PageWithSidebar } from '@/features/global/organisms';
import { HomeListTemplate } from '../templates';

export function HomeListPage() {
  const [activeTab, setActiveTab] = useState<'articles' | 'courses'>('articles');

  const { 
    data: articlesData, 
    isLoading: isLoadingArticles, 
    error: articlesError, 
    refetch: refetchArticles 
  } = useGetArticles({ limit: 20, offset: 0 });
  
  const { 
    data: coursesData, 
    isLoading: isLoadingCourses, 
    error: coursesError, 
    refetch: refetchCourses 
  } = useGetCourses({ limit: 20, offset: 0 });

  return (
    <PageWithSidebar>
      <HomeListTemplate
      activeTab={activeTab}
      onTabChange={setActiveTab}
      articles={articlesData?.articles ?? []}
      courses={coursesData?.courses ?? []}
      isLoadingArticles={isLoadingArticles}
      isLoadingCourses={isLoadingCourses}
      articlesError={articlesError}
      coursesError={coursesError}
      onRetryArticles={refetchArticles}
      onRetryCourses={refetchCourses}
      />
    </PageWithSidebar>
  );
}
