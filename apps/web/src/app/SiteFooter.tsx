import { Link } from 'react-router';

import { SiteLogo } from '../components/SiteLogo';
import { env } from '../lib/env';
import { pickText, useLocale } from '../lib/i18n';
import {
  SITE_COPYRIGHT,
  SITE_DISCLAIMER,
  SITE_NAME_EN,
  SITE_NAME_ZH,
  SITE_TITLE,
} from '../lib/site';
import { getNavEntries } from '../lib/site-nav';
import { useSiteMeta } from '../lib/site-meta';

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 版本 / 构建号属非关键元信息：接口未就绪或失败时静默降级为仅显示前端版本号 */
export function SiteFooter() {
  const { data } = useSiteMeta();
  const { locale, t } = useLocale();

  const parts = data
    ? [
        `v${data.version}`,
        `build ${data.buildSha}`,
        ...(data.buildTime !== ''
          ? [t('footer.buildAt', { time: formatDateTime(data.buildTime) })]
          : []),
        ...(data.dataUpdatedAt !== null
          ? [t('footer.dataUpdatedAt', { time: formatDateTime(data.dataUpdatedAt) })]
          : []),
      ]
    : [`v${env.appVersion}`];

  const navLinks = getNavEntries().filter((entry) => entry.to !== undefined);

  return (
    <footer className="relative border-t border-edge bg-panel text-xs text-ink-muted">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/30 to-transparent"
      />
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <SiteLogo size={24} />
            <span className="font-display text-sm font-bold text-gold">{SITE_NAME_ZH}</span>
            <span className="text-[11px] text-ink-soft">{SITE_NAME_EN}</span>
          </div>
          <p>
            {SITE_COPYRIGHT} · {pickText(SITE_TITLE, locale)}
          </p>
          <p className="leading-relaxed">{pickText(SITE_DISCLAIMER, locale)}</p>
        </div>

        <div className="space-y-2">
          <h2 className="text-[11px] font-bold tracking-wider text-ink-soft uppercase">
            {t('home.sections')}
          </h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5">
            {navLinks.map((entry) => (
              <li key={entry.key}>
                <Link
                  to={entry.to ?? '/'}
                  className="transition-colors duration-150 hover:text-gold"
                >
                  {pickText(entry.label, locale)}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2">
          <h2 className="text-[11px] font-bold tracking-wider text-ink-soft uppercase">
            {pickText({ 'zh-CN': '构建信息', 'en-US': 'Build' }, locale)}
          </h2>
          <p className="font-mono leading-relaxed break-words">{parts.join(' · ')}</p>
        </div>
      </div>
    </footer>
  );
}
