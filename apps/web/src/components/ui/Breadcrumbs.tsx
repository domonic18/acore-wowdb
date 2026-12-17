import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { Link } from 'react-router';

import { cn } from '../../lib/cn';

export interface Crumb {
  readonly label: string;
  readonly to?: string;
}

export function Breadcrumbs({
  items,
  label,
  className,
}: {
  readonly items: readonly Crumb[];
  readonly label?: string;
  readonly className?: string;
}) {
  return (
    <nav aria-label={label} className={cn('text-xs text-ink-soft', className)}>
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, index) => (
          <Fragment key={`${item.label}-${index}`}>
            {index > 0 && (
              <li aria-hidden="true" className="flex items-center text-ink-muted">
                <ChevronRight size={12} />
              </li>
            )}
            <li className="flex items-center">
              {item.to !== undefined ? (
                <Link
                  to={item.to}
                  className="rounded px-1 py-0.5 transition-colors duration-150 hover:text-gold"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="px-1 py-0.5 font-medium text-ink">{item.label}</span>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
