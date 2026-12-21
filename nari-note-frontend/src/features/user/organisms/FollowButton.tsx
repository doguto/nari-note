import { Loader2, UserCheck, UserMinus, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface FollowButtonProps {
  isFollowing: boolean;
  onClick: () => void;
  disabled?: boolean;
}

export function FollowButton({ isFollowing, onClick, disabled = false }: FollowButtonProps) {
  if (!isFollowing) {
    return (
      <Button onClick={onClick} disabled={disabled}>
        {disabled ? <Loader2 className="animate-spin" /> : <UserPlus />}
        フォロー
      </Button>
    );
  }

  // disabled 中は pointer-events-none でホバーが外れ表示が揺れるため、ホバーによる切り替えをしない
  if (disabled) {
    return (
      <Button disabled className="bg-brand-primary-light text-brand-primary-dark font-bold">
        <Loader2 className="animate-spin" />
        フォロー中
      </Button>
    );
  }

  return (
    <Button
      onClick={onClick}
      aria-label="フォロー中（押すとフォロー解除）"
      className="group bg-brand-primary-light text-brand-primary-dark font-bold hover:bg-danger-50 hover:text-danger-700"
    >
      <span className="inline-flex items-center gap-2 group-hover:hidden">
        <UserCheck />
        フォロー中
      </span>
      <span className="hidden items-center gap-2 group-hover:inline-flex">
        <UserMinus />
        フォロー解除
      </span>
    </Button>
  );
}
