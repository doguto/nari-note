import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

interface CourseTitleInputProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

export function CourseTitleInput({ value, onChange, error }: CourseTitleInputProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor="course-title">
        講座名 <span className="text-danger-500">*</span>
      </Label>
      <Input
        id="course-title"
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="講座名を入力してください"
        required
        maxLength={100}
        aria-invalid={!!error}
      />
      {error && <p className="text-sm text-danger-500">{error}</p>}
    </div>
  );
}
