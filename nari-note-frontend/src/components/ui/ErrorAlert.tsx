interface ErrorAlertProps {
  message: string;
}

export function ErrorAlert({ message }: ErrorAlertProps) {
  return (
    <div className="bg-danger-50 border border-danger-200 rounded p-3 mb-4" role="alert" aria-live="polite">
      <p className="text-danger-600 text-sm">{message}</p>
    </div>
  );
}
