import { Suspense } from 'react';
import { VerifyEmailPage } from '@/features/auth/pages';

export default function ValidatePageRoute() {
  return (
    <Suspense>
      <VerifyEmailPage />
    </Suspense>
  );
}
