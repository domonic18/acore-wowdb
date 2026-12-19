import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';
import { Button } from './Button';

export interface ErrorStateProps {
  readonly message: ReactNode;
  readonly description?: ReactNode;
  readonly onRetry?: () => void;
  readonly retryLabel?: string;
  readonly className?: string;
}

/** 加载失败提示：红色面板 + 可选重试按钮 */
export function ErrorState({
  message,
  description,
  onRetry,
  retryLabel = 'Retry',
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-panel border border-danger-edge bg-danger-bg/70 px-6 py-10 text-center',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-11 w-11 items-center justify-center rounded-full border border-danger-edge bg-danger-bg text-danger"
      >
        <AlertTriangle size={20} />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-medium text-danger">{message}</p>
        {description !== undefined && <p className="text-xs text-ink-muted">{description}</p>}
      </div>
      {onRetry !== undefined && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCcw size={13} aria-hidden="true" />
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
