import type { ReactNode } from 'react';

import { type MessageKey, useLocale } from '../../lib/i18n';
import { cn } from '../../lib/cn';

export type Fact = readonly [labelKey: MessageKey, value: ReactNode];

/** 过滤掉条件不成立的事实行（页面用 `cond ? [key, value] : null` 表达） */
export function factsOf(entries: readonly (Fact | null)[]): Fact[] {
  return entries.filter((entry): entry is Fact => entry !== null);
}

export const SECTION_CLASS = 'rounded-panel border border-edge bg-panel p-4 shadow-panel sm:p-5';
export const SUBHEAD_CLASS = 'mb-1.5 text-xs font-bold tracking-wider text-ink-soft uppercase';

function SectionHeading({ children }: { readonly children: string }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 font-display text-base font-bold leading-tight text-gold">
      <span
        aria-hidden="true"
        className="h-4 w-1 shrink-0 rounded-full bg-gradient-to-b from-gold to-gold/25"
      />
      {children}
    </h2>
  );
}

export function FactGrid({
  title,
  facts,
}: {
  readonly title: string;
  readonly facts: readonly Fact[];
}) {
  const { t } = useLocale();
  if (facts.length === 0) return null;
  return (
    <div className={SECTION_CLASS}>
      <SectionHeading>{title}</SectionHeading>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-3">
        {facts.map(([labelKey, value]) => (
          <div key={labelKey} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-xs text-ink-muted">{t(labelKey)}</dt>
            <dd className="text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function DetailSection({
  title,
  children,
  className,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <section className={cn(SECTION_CLASS, className)}>
      <SectionHeading>{title}</SectionHeading>
      {children}
    </section>
  );
}

export function SubHead({ children }: { readonly children: ReactNode }) {
  return <h3 className={SUBHEAD_CLASS}>{children}</h3>;
}

/** 「—」占位：字典页大量可选字段为空时的统一兜底 */
export function Dash() {
  return <span className="text-ink-muted">—</span>;
}
