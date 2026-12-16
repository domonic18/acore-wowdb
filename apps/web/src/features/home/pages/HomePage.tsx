import { Link } from 'react-router';

import { ItemIcon } from '../../../components/ItemIcon';
import { SiteLogo } from '../../../components/SiteLogo';
import { SiteSearchBox } from '../../../components/SiteSearchBox';
import { pickText, useLocale } from '../../../lib/i18n';
import {
  POPULAR_SEARCHES,
  SITE_NAME_EN,
  SITE_NAME_ZH,
  SITE_SECTIONS,
  SITE_TAGLINE,
  type SiteSection,
} from '../../../lib/site';
import { usePageTitle } from '../../../lib/use-page-title';
import { useSiteMeta } from '../../site/hooks';

/** 分区卡图标边框统一用站点强调色，与卡片悬停描边一致 */
const SECTION_ICON_COLOR = '#ffd100';

function SectionCard({
  section,
  count,
}: {
  section: SiteSection;
  count: number | null | undefined;
}) {
  const { locale, t, tn } = useLocale();
  const label = pickText(section.label, locale);
  const description = pickText(section.description, locale);
  const title = (
    <>
      <span className="text-base font-bold">{label}</span>
      {section.to === undefined && (
        <span className="ml-2 rounded bg-[#1b1e23] px-1.5 py-0.5 text-[10px] text-[#7d7a70]">
          {t('common.comingSoon')}
        </span>
      )}
    </>
  );
  const body = (
    <div className="min-w-0">
      <div className="flex items-center">{title}</div>
      <p className="mt-1 font-mono text-xs text-[#ffd100]">
        {count === null || count === undefined ? '—' : tn('home.statCount', count)}
      </p>
      <p className="mt-2 text-xs text-[#7d7a70] group-hover:text-[#a39f93]">{description}</p>
    </div>
  );

  if (section.to === undefined) {
    return (
      <div
        aria-disabled="true"
        className="cursor-not-allowed rounded border border-[#2a2d33]/60 bg-[#0f1115] p-4 opacity-60"
      >
        <div className="flex items-start gap-3">
          <ItemIcon icon={section.icon} name={label} color={SECTION_ICON_COLOR} decorative />
          {body}
        </div>
      </div>
    );
  }

  return (
    <Link
      to={section.to}
      className="group rounded border border-[#2a2d33] bg-[#12151a] p-4 hover:border-[#ffd100]"
    >
      <div className="flex items-start gap-3">
        <ItemIcon icon={section.icon} name={label} color={SECTION_ICON_COLOR} decorative />
        {body}
      </div>
    </Link>
  );
}

export function HomePage() {
  usePageTitle();
  const { locale, t } = useLocale();
  const { data } = useSiteMeta();
  const stats = data?.stats;

  return (
    <section className="space-y-10">
      <div className="flex flex-col items-center gap-4 py-8 text-center">
        <SiteLogo size={96} />
        <h1 className="text-3xl font-bold text-[#ffd100]">
          {SITE_NAME_ZH}
          <span className="ml-3 text-xl font-medium text-[#a39f93]">{SITE_NAME_EN}</span>
        </h1>
        <p className="text-sm text-[#a39f93]">{pickText(SITE_TAGLINE, locale)}</p>
        <div className="w-full max-w-2xl">
          <SiteSearchBox size="lg" />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#7d7a70]">
          <span>{t('home.popularSearches')}</span>
          {POPULAR_SEARCHES.map((search) => (
            <Link
              key={search.q}
              to={`/search?${new URLSearchParams({ q: search.q })}`}
              className="hover:text-[#ffd100]"
            >
              {search.label}
            </Link>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-sm font-bold text-[#a39f93]">{t('home.sections')}</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SITE_SECTIONS.map((section) => (
            <SectionCard
              key={section.key}
              section={section}
              count={section.statKey === undefined ? undefined : stats?.[section.statKey]}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
