import { Compass, Home } from 'lucide-react';
import { Link } from 'react-router';

import { Button } from '../../../components/ui/Button';
import { SiteSearchBox } from '../../../components/SiteSearchBox';
import { pickText, useLocale } from '../../../lib/i18n';
import { getNavEntries } from '../../../lib/site';
import { usePageTitle } from '../../../lib/use-page-title';

/** 未匹配路由兜底页：404 提示 + 全站搜索 + 常用入口 */
export function NotFoundPage() {
  const { locale, t } = useLocale();
  usePageTitle(t('notFound.title'));
  const quickLinks = getNavEntries(locale).filter((entry) => entry.to !== undefined);

  return (
    <section className="flex flex-col items-center gap-8 py-10 text-center sm:py-16">
      <div className="relative">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 rounded-full bg-gold/10 blur-3xl"
        />
        <p className="font-display text-7xl font-bold tracking-widest text-gold/90 sm:text-8xl">
          {t('notFound.code')}
        </p>
      </div>
      <div className="max-w-xl space-y-2">
        <h1 className="font-display text-2xl font-bold text-gold sm:text-3xl">
          {t('notFound.title')}
        </h1>
        <p className="text-sm text-ink-soft">{t('notFound.description')}</p>
      </div>

      <div className="w-full max-w-2xl">
        <SiteSearchBox size="lg" />
      </div>

      <div className="w-full max-w-2xl space-y-3">
        <h2 className="flex items-center justify-center gap-1.5 text-xs font-medium tracking-wider text-ink-soft uppercase">
          <Compass size={14} aria-hidden="true" />
          {t('notFound.quickLinks')}
        </h2>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {quickLinks.map((entry) =>
            entry.to !== undefined ? (
              <Link
                key={entry.key}
                to={entry.to}
                className="rounded-md border border-edge bg-panel-raised px-3 py-1.5 text-xs text-ink-soft transition-colors duration-150 hover:border-gold-dim hover:bg-panel-hover hover:text-gold"
              >
                {pickText(entry.label, locale)}
              </Link>
            ) : null,
          )}
        </div>
      </div>

      <Link to="/">
        <Button variant="primary" size="md">
          <Home size={15} aria-hidden="true" />
          {t('notFound.backHome')}
        </Button>
      </Link>
    </section>
  );
}
