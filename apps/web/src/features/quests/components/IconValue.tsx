import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** 事实值前缀小图标（经验 / 金钱等），图标仅装饰 */
export function IconValue({
  icon: Icon,
  children,
}: {
  readonly icon: LucideIcon;
  readonly children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className="h-3.5 w-3.5 text-gold-dim" />
      {children}
    </span>
  );
}
