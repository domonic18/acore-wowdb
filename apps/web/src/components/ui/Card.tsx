import type { HTMLAttributes } from 'react';

import { cn } from '../../lib/cn';

/** 站内统一面板：深色底 + 细边框 + 顶部内高光 */
export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-panel border border-edge bg-panel shadow-panel transition-colors duration-150',
        className,
      )}
      {...rest}
    />
  );
}
