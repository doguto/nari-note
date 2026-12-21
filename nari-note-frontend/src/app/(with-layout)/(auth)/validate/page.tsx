import { Suspense } from 'react';
import { VerifyEmailPage } from '@/features/auth/pages';

export default function VerifyEmailPageRoute() {
  return (
    <Suspense>
      <VerifyEmailPage />
    </Suspense>
  );
}
