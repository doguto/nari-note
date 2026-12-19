import { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/metadata';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/articles/my-articles',
          '/articles/new',
          '/articles/*/edit',
          '/courses/new',
          '/courses/my-courses',
          '/courses/*/edit',
          '/settings/',
          '/debug/',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
