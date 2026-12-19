import { PageWithoutSidebar } from '@/features/global/organisms';
import { PrivacyPolicyTemplate } from '../templates';

/**
 * PrivacyPolicyPage - Page Component
 *
 * プライバシーポリシーページ
 */
export function PrivacyPolicyPage() {
  return (
    <PageWithoutSidebar>
      <PrivacyPolicyTemplate />
    </PageWithoutSidebar>
  );
}
