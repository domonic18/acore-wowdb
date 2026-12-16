import { ENTITY_TYPES, type EntityType, type SearchHit } from '@acore-wowdb/shared';
import { Link, useSearchParams } from 'react-router';

import { DictLink, isDictEntityType } from '../../../components/DictLink';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { ObjectLink } from '../../../components/tooltip/ObjectLink';
import { QuestLink } from '../../../components/tooltip/QuestLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { ZoneLink } from '../../../components/ZoneLink';
import { ENTITY_TYPE_LABEL_KEYS, useEntityName, useLocale } from '../../../lib/i18n';
import { qualityColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { useSearch, useSearchOverview } from '../hooks';

const PAGE_SIZE = 20;

function parseType(raw: string | null): EntityType | undefined {
  return raw && (ENTITY_TYPES as readonly string[]).includes(raw) ? (raw as EntityType) : undefined;
}

function HitName({ hit }: { hit: SearchHit }) {
  const name = useEntityName(hit.nameZh, hit.nameEn);
  if (hit.entityType === 'item') {
    return (
      <ItemLink
        id={hit.entityId}
        nameZh={hit.nameZh}
        nameEn={hit.nameEn}
        quality={hit.quality}
        icon={hit.icon}
        showIcon
      />
    );
  }
  if (hit.entityType === 'npc') {
    return (
      <NpcLink id={hit.entityId} nameZh={hit.nameZh} nameEn={hit.nameEn} icon={hit.icon} showIcon />
    );
  }
  if (hit.entityType === 'object') {
    return <ObjectLink id={hit.entityId} nameZh={hit.nameZh} nameEn={hit.nameEn} />;
  }
  if (hit.entityType === 'quest') {
    return <QuestLink id={hit.entityId} nameZh={hit.nameZh} nameEn={hit.nameEn} />;
  }
  if (hit.entityType === 'zone') {
    return <ZoneLink id={hit.entityId} nameZh={hit.nameZh} nameEn={hit.nameEn} />;
  }
  if (hit.entityType === 'spell' || hit.entityType === 'mount') {
    return (
      <SpellLink
        id={hit.entityId}
        nameZh={hit.nameZh}
        nameEn={hit.nameEn}
        icon={hit.icon}
        showIcon
      />
    );
  }
  if (isDictEntityType(hit.entityType)) {
    return (
      <DictLink
        type={hit.entityType}
        id={hit.entityId}
        nameZh={hit.nameZh}
        nameEn={hit.nameEn}
        icon={hit.icon}
        showIcon
      />
    );
  }
  return <span style={{ color: qualityColor(hit.quality) }}>{name.primary}</span>;
}

function HitTable({ hits, showType }: { hits: readonly SearchHit[]; showType: boolean }) {
  const { t } = useLocale();
  return (
    <div className="overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
            <th className="px-3 py-2">{t('search.col.name')}</th>
            <th className="px-3 py-2">{t('search.col.subclass')}</th>
            {showType && <th className="px-3 py-2">{t('search.col.type')}</th>}
            <th className="px-3 py-2 text-right">{t('search.col.ilvl')}</th>
            <th className="px-3 py-2 text-right">{t('search.col.reqLevel')}</th>
          </tr>
        </thead>
        <tbody>
          {hits.map((hit) => (
            <tr
              key={`${hit.entityType}:${hit.entityId}`}
              className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
            >
              <td className="px-3 py-2">
                <HitName hit={hit} />
              </td>
              <td className="px-3 py-2 text-[#a39f93]">{hit.subTextZh || '—'}</td>
              {showType && (
                <td className="px-3 py-2 text-xs text-[#7d7a70]">
                  {t(ENTITY_TYPE_LABEL_KEYS[hit.entityType])}
                </td>
              )}
              <td className="px-3 py-2 text-right font-mono text-[#ffd100]">
                {hit.itemLevel > 0 ? hit.itemLevel : '—'}
              </td>
              <td className="px-3 py-2 text-right font-mono text-[#a39f93]">
                {hit.reqLevel > 0 ? hit.reqLevel : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TAB_CLASS = ({ selected }: { selected: boolean }) =>
  `whitespace-nowrap border-b-2 px-3 py-1.5 text-sm ${
    selected
      ? 'border-[#ffd100] font-medium text-[#ffd100]'
      : 'border-transparent text-[#a39f93] hover:text-[#ffd100]'
  }`;

export function SearchPage() {
  const { locale, t, tn } = useLocale();
  const [params, setParams] = useSearchParams();
  const keyword = params.get('q') ?? '';
  const trimmed = keyword.trim();
  const rawPage = params.get('page');
  const page = rawPage && /^[1-9]\d*$/.test(rawPage) ? Number(rawPage) : 1;
  const type = parseType(params.get('type'));

  const overview = useSearchOverview(trimmed);
  // 未选类型时只展示总览分组，分页列表请求按类型 tab 才发起
  const search = useSearch({ q: trimmed, type, page, pageSize: PAGE_SIZE }, type !== undefined);
  const groups = overview.data ?? [];
  const totalPages = search.data
    ? Math.max(1, Math.ceil(search.data.total / search.data.pageSize))
    : 1;
  usePageTitle(trimmed ? t('search.titleWithQuery', { q: trimmed }) : t('search.title'));

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) next.delete('page');
    else next.set('page', String(nextPage));
    setParams(next);
  }

  function typeUrl(nextType?: EntityType): string {
    const next = new URLSearchParams();
    next.set('q', keyword);
    if (nextType !== undefined) next.set('type', nextType);
    return `/search?${next.toString()}`;
  }

  const tabs = groups.map((group) => ({
    entityType: group.entityType,
    label: `${t(ENTITY_TYPE_LABEL_KEYS[group.entityType])} ${group.total.toLocaleString(locale)}`,
  }));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold text-[#ffd100]">{t('search.title')}</h1>
      </div>

      <input
        type="search"
        aria-label={t('search.keywordLabel')}
        value={keyword}
        onChange={(event) => {
          const next = event.target.value;
          setParams(next ? { q: next } : {}, { replace: true });
        }}
        placeholder={t('search.keywordPlaceholder')}
        className="w-full max-w-md rounded border border-[#2a2d33] bg-[#12151a] px-3 py-2 text-sm outline-none focus:border-[#ffd100]"
      />

      {trimmed === '' && <p className="text-sm text-[#7d7a70]">{t('search.prompt')}</p>}

      {trimmed !== '' && (overview.isPending || (type !== undefined && search.isPending)) && (
        <p className="text-sm text-[#a39f93]">{t('common.loading')}</p>
      )}

      {(overview.isError || search.isError) && (
        <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
          {t('search.failed')}
        </p>
      )}

      {tabs.length > 0 && (
        <div
          role="tablist"
          aria-label={t('search.tabsLabel')}
          className="flex flex-wrap gap-1 border-b border-[#2a2d33]"
        >
          <Link
            role="tab"
            aria-selected={type === undefined}
            to={typeUrl()}
            className={TAB_CLASS({ selected: type === undefined })}
          >
            {t('search.tabAll')}
          </Link>
          {tabs.map((tab) => (
            <Link
              key={tab.entityType}
              role="tab"
              aria-selected={type === tab.entityType}
              to={typeUrl(tab.entityType)}
              className={TAB_CLASS({ selected: type === tab.entityType })}
            >
              {tab.label}
            </Link>
          ))}
        </div>
      )}

      {trimmed !== '' && overview.isSuccess && groups.length === 0 && (
        <p className="text-sm text-[#a39f93]">{t('search.empty')}</p>
      )}

      {type === undefined &&
        groups.map((group) => (
          <section key={group.entityType} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-[#e6e1d3]">
                {t(ENTITY_TYPE_LABEL_KEYS[group.entityType])}
                <span className="ml-2 text-xs font-normal text-[#a39f93]">
                  {tn('search.groupTotal', group.total)}
                </span>
              </h2>
              {group.total > group.items.length && (
                <Link
                  to={typeUrl(group.entityType)}
                  className="text-xs text-[#a39f93] hover:text-[#ffd100]"
                >
                  {t('search.more')}
                </Link>
              )}
            </div>
            <HitTable hits={group.items} showType={false} />
          </section>
        ))}

      {type !== undefined && search.data && search.data.items.length === 0 && (
        <p className="text-sm text-[#a39f93]">{t('search.empty')}</p>
      )}

      {type !== undefined && search.data && search.data.items.length > 0 && (
        <>
          <p className="text-xs text-[#a39f93]">
            {t('search.hitTotal', {
              count: search.data.total.toLocaleString(locale),
              page: search.data.page,
              pages: totalPages,
            })}
          </p>
          <HitTable hits={search.data.items} showType={false} />

          {search.data.total > PAGE_SIZE && (
            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
                className="cursor-pointer rounded border border-[#2a2d33] bg-[#12151a] px-3 py-1.5 hover:border-[#ffd100] disabled:opacity-40"
              >
                {t('common.prevPage')}
              </button>
              <span className="text-xs text-[#a39f93]">
                {t('common.pageStatus', { page: search.data.page, pages: totalPages })}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
                className="cursor-pointer rounded border border-[#2a2d33] bg-[#12151a] px-3 py-1.5 hover:border-[#ffd100] disabled:opacity-40"
              >
                {t('common.nextPage')}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
