import Link from 'next/link';
import { UserAvatar } from '@/components/ui';

interface UserListItemProps {
  userId: string;
  username: string;
  userIconImageUrl?: string;
}

export function UserListItem({ userId, username, userIconImageUrl }: UserListItemProps) {
  return (
    <Link
      href={`/users/${userId}`}
      className="flex items-center gap-4 p-4 hover:bg-gray-50 cursor-pointer transition-colors rounded-lg"
    >
      {/* ユーザーアイコン */}
      <UserAvatar username={username} userIconImageUrl={userIconImageUrl} size="md" />
      
      {/* ユーザー情報 */}
      <div className="flex-1 min-w-0">
        <div className="font-bold text-brand-text truncate">
          {username}
        </div>
      </div>
    </Link>
  );
}
