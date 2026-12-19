import type { ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';

import { CompareTray } from '../components/CompareTray';
import { LocaleMenu } from '../components/LocaleMenu';
import { MobileNav } from '../components/MobileNav';
import { NavMenu } from '../components/NavMenu';
import { SiteLogo } from '../components/SiteLogo';
import { SiteSearchBox } from '../components/SiteSearchBox';
import { useCompareItems } from '../lib/compare';
import { SITE_NAME_EN, SITE_NAME_ZH } from '../lib/site';
import { getNavEntries } from '../lib/site-nav';
import { SiteFooter } from './SiteFooter';

/** `?embed=1` 时隐藏导航与页脚，供 iframe 嵌入（与同生态站点共用协议） */
export function AppShell({ children }: { children: ReactNode }) {
  const [params] = useSearchParams();
  const location = useLocation();
  const embedded = params.get('embed') === '1';
  const hasCompareItems = useCompareItems().length > 0;
  const hasCompareTray = !embedded && hasCompareItems;

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {!embedded && (
        <header className="sticky top-0 z-40 border-b border-edge/80 bg-canvas/85 backdrop-blur-md">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-gold/35 to-transparent"
          />
          <nav className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-6">
            <Link to="/" className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <SiteLogo size={28} />
              <span className="font-display text-base font-bold tracking-wide text-gold">
                {SITE_NAME_ZH}
              </span>
              <span className="hidden text-xs text-ink-soft sm:inline">{SITE_NAME_EN}</span>
            </Link>

            <div className="hidden min-w-0 flex-1 items-center gap-x-2 lg:flex">
              {getNavEntries().map((entry) => (
                <NavMenu key={entry.key} entry={entry} />
              ))}
            </div>

            {/* 窄屏搜索框独占第二行，避免挤压缩排品牌与导航文字 */}
            <div className="order-last w-full sm:order-none sm:ml-auto sm:w-auto lg:ml-1">
              <SiteSearchBox size="sm" />
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-1 lg:ml-0">
              <MobileNav key={`${location.pathname}${location.search}`} />
              <LocaleMenu />
            </div>
          </nav>
        </header>
      )}

      <main
        className={`mx-auto w-full max-w-7xl flex-1 px-4 pt-6 sm:px-6 sm:pt-8 ${
          hasCompareTray ? 'pb-28' : 'pb-6 sm:pb-8'
        }`}
      >
        {children}
      </main>

      {!embedded && <CompareTray />}
      {!embedded && <SiteFooter />}
    </div>
  );
}
