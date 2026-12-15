import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';

import { LocaleMenu } from '../components/LocaleMenu';
import { NavMenu } from '../components/NavMenu';
import { SiteLogo } from '../components/SiteLogo';
import { SiteSearchBox } from '../components/SiteSearchBox';
import { useLocale } from '../lib/i18n';
import { getNavEntries, SITE_NAME_EN, SITE_NAME_ZH } from '../lib/site';
import { SiteFooter } from './SiteFooter';

/** `?embed=1` 时隐藏导航与页脚，供 iframe 嵌入（与同生态站点共用协议） */
export function AppShell({ children }: { children: ReactNode }) {
  const [params] = useSearchParams();
  const { locale } = useLocale();
  const embedded = params.get('embed') === '1';

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0d10] text-[#e6e1d3]">
      {!embedded && (
        <header className="border-b border-[#2a2d33] bg-[#12151a] px-6 py-2.5">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2">
            <Link to="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <SiteLogo size={28} />
              <span className="text-base font-bold text-[#ffd100]">{SITE_NAME_ZH}</span>
              <span className="hidden text-xs text-[#a39f93] sm:inline">{SITE_NAME_EN}</span>
            </Link>
            {getNavEntries(locale).map((entry) => (
              <NavMenu key={entry.key} entry={entry} />
            ))}
            {/* 窄屏搜索框独占第二行，避免挤压缩排品牌与导航文字 */}
            <div className="order-last w-full sm:order-none sm:ml-auto sm:w-auto">
              <SiteSearchBox size="sm" />
            </div>
            <LocaleMenu />
          </nav>
        </header>
      )}

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-6">{children}</main>

      {!embedded && <SiteFooter />}
    </div>
  );
}
