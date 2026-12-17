import { ChevronDown } from 'lucide-react';
import type { SelectHTMLAttributes } from 'react';

import { cn } from '../../lib/cn';
import { INPUT_CLASS } from './TextInput';

export interface SelectFieldProps extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'className'
> {
  readonly className?: string;
}

/** 保留原生 <select>（combobox / option 语义与移动端原生选择器），只重绘外观 */
export function SelectField({ className, children, ...rest }: SelectFieldProps) {
  return (
    <span className={cn('relative flex w-full items-center', className)}>
      <select className={cn(INPUT_CLASS, 'cursor-pointer appearance-none pr-8')} {...rest}>
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        size={14}
        className="pointer-events-none absolute right-2.5 text-ink-muted"
      />
    </span>
  );
}
