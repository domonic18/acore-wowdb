import { ArrowRight, Sparkles } from 'lucide-react';
import { Link } from 'react-router';

import { ItemIcon } from '../../../components/ItemIcon';
import { SiteLogo } from '../../../components/SiteLogo';
import { SiteSearchBox } from '../../../components/SiteSearchBox';
import { pickText, useLocale, type MessageKey } from '../../../lib/i18n';
import {
  POPULAR_SEARCHES,
  SITE_NAME_EN,
  SITE_NAME_ZH,
  SITE_SECTIONS,
  SITE_TAGLINE,
  type SiteSection,
} from '../../../lib/site';
import { usePageTitle } from '../../../lib/use-page-title';
import { useSiteMeta } from '../../../lib/site-meta';

/** 分区卡图标边框统一用站点强调色，与卡片悬停描边一致 */
const SECTION_ICON_COLOR = '#ffd100';

const STAT_ITEMS: readonly {
  readonly key: 'items' | 'npcs' | 'spells' | 'quests' | 'zones';
  readonly labelKey: MessageKey;
}[] = [
  { key: 'items', labelKey: 'entityType.item' },
  { key: 'npcs', labelKey: 'entityType.npc' },
  { key: 'spells', labelKey: 'entityType.spell' },
  { key: 'quests', labelKey: 'entityType.quest' },
  { key: 'zones', labelKey: 'entityType.zone' },
];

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
      <span className="font-display text-base font-bold leading-tight">{label}</span>
      {section.to === undefined && (
        <span className="ml-2 rounded bg-edge-subtle px-1.5 py-0.5 text-[10px] text-ink-muted">
          {t('common.comingSoon')}
        </span>
      )}
    </>
  );
  const body = (
    <div className="min-w-0 flex-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center">{title}</div>
        {section.to !== undefined && (
          <ArrowRight
            size={14}
            aria-hidden="true"
            className="shrink-0 -translate-x-1 text-ink-muted opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-gold group-hover:opacity-100"
          />
        )}
      </div>
      <p className="mt-1.5 font-mono text-xs tabular-nums text-gold">
        {count === null || count === undefined ? '—' : tn('home.statCount', count)}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-ink-muted transition-colors duration-150 group-hover:text-ink-soft">
        {description}
      </p>
    </div>
  );

  if (section.to === undefined) {
    return (
      <div
        aria-disabled="true"
        className="group cursor-not-allowed rounded-panel border border-edge/60 bg-panel/50 p-4 opacity-60"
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
      className="group rounded-panel border border-edge bg-panel p-4 shadow-panel transition-all duration-200 hover:-translate-y-0.5 hover:border-gold/60 hover:bg-panel-raised hover:shadow-glow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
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
      <div className="relative overflow-hidden rounded-panel border border-edge bg-panel/50 px-4 py-12 text-center shadow-panel sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_260px_at_50%_-40px,rgba(255,209,0,0.14),transparent_70%),repeating-linear-gradient(90deg,rgba(255,255,255,0.012)_0_1px,transparent_1px_48px)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent"
        />

        <div className="relative flex flex-col items-center gap-5">
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 scale-125 rounded-full bg-gold/20 blur-2xl"
            />
            <SiteLogo size={92} />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-bold tracking-wide text-gold sm:text-4xl">
              {SITE_NAME_ZH}
              <span className="ml-3 font-sans text-lg font-medium tracking-normal text-ink-soft sm:text-xl">
                {SITE_NAME_EN}
              </span>
            </h1>
            <p className="text-sm text-ink-soft">{pickText(SITE_TAGLINE, locale)}</p>
          </div>
          <div className="w-full max-w-2xl">
            <SiteSearchBox size="lg" />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <Sparkles size={12} aria-hidden="true" className="text-gold/70" />
              {t('home.popularSearches')}
            </span>
            {POPULAR_SEARCHES.map((search) => (
              <Link
                key={search.q}
                to={`/search?${new URLSearchParams({ q: search.q })}`}
                className="rounded-full border border-edge bg-canvas/70 px-2.5 py-0.5 text-ink-soft transition-colors duration-150 hover:border-gold-dim hover:text-gold"
              >
                {search.label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {stats !== undefined && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {STAT_ITEMS.map((item) => (
            <div
              key={item.key}
              className="flex flex-col rounded-panel border border-edge bg-panel px-4 py-3 text-center shadow-panel transition-colors duration-150 hover:border-gold-dim"
            >
              <dt className="order-2 mt-1 text-xs text-ink-soft">{t(item.labelKey)}</dt>
              <dd className="order-1 font-display text-2xl font-bold tabular-nums text-gold">
                {(stats[item.key] ?? 0).toLocaleString(locale)}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div>
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink-soft">
          <span
            aria-hidden="true"
            className="h-4 w-1 shrink-0 rounded-full bg-gradient-to-b from-gold to-gold/25"
          />
          {t('home.sections')}
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
