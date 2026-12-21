import { ENTITY_TYPES, PAGINATION, type EntityType, type SearchHit } from '@acore-wowdb/shared';
import { Search } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';

import { EntityLink } from '../../../components/EntityLink';
import { Section } from '../../../components/ui/Section';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Pagination } from '../../../components/ui/Pagination';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { Tabs } from '../../../components/ui/Tabs';
import { TextInput } from '../../../components/ui/TextInput';
import { sendBeacon } from '../../../lib/beacon';
import { ENTITY_TYPE_LABEL_KEYS, useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { useDebouncedValue } from '../../../lib/use-debounced-value';
import { usePageTitle } from '../../../lib/use-page-title';
import { useSearch, useSearchOverview } from '../hooks';

/** 输入停顿这么久且总览成功后才上报搜索词，避免把每个按键都算作一次搜索 */
const SEARCH_BEACON_DEBOUNCE_MS = 800;

function parseType(raw: string | null): EntityType | undefined {
  return raw && (ENTITY_TYPES as readonly string[]).includes(raw) ? (raw as EntityType) : undefined;
}

function HitTable({ hits, showType }: { hits: readonly SearchHit[]; showType: boolean }) {
  const { t } = useLocale();
  const columns = [
    { label: t('search.col.name') },
    { label: t('search.col.subclass') },
    ...(showType ? [{ label: t('search.col.type') }] : []),
    { label: t('search.col.ilvl'), align: 'right' as const },
    { label: t('search.col.reqLevel'), align: 'right' as const },
  ];
  return (
    <DataTable columns={columns}>
      {hits.map((hit) => (
        <tr key={`${hit.entityType}:${hit.entityId}`} className={TR_CLASS}>
          <td className={TD_NAME_CLASS}>
            <EntityLink
              type={hit.entityType}
              id={hit.entityId}
              nameZh={hit.nameZh}
              nameEn={hit.nameEn}
              quality={hit.quality}
              icon={hit.icon}
              showIcon
            />
          </td>
          <td className={TD_CLASS}>{hit.subTextZh || '—'}</td>
          {showType && (
            <td className={`${TD_CLASS} text-ink-muted`}>
              {t(ENTITY_TYPE_LABEL_KEYS[hit.entityType])}
            </td>
          )}
          <td className={`${TD_CLASS} text-right font-mono text-gold`}>
            {hit.itemLevel > 0 ? hit.itemLevel : '—'}
          </td>
          <td className={`${TD_CLASS} text-right font-mono`}>
            {hit.reqLevel > 0 ? hit.reqLevel : '—'}
          </td>
        </tr>
      ))}
    </DataTable>
  );
}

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
  const search = useSearch(
    { q: trimmed, type, page, pageSize: PAGINATION.defaultPageSize },
    type !== undefined,
  );
  const groups = overview.data ?? [];
  const totalPages = search.data ? calcTotalPages(search.data.total, search.data.pageSize) : 1;
  usePageTitle(trimmed ? t('search.titleWithQuery', { q: trimmed }) : t('search.title'));

  const beaconKeyword = useDebouncedValue(trimmed, SEARCH_BEACON_DEBOUNCE_MS);
  const reportedKeywordRef = useRef<string | null>(null);
  useEffect(() => {
    if (trimmed === '') {
      reportedKeywordRef.current = null;
      return;
    }
    if (beaconKeyword !== trimmed || !overview.isSuccess) return;
    if (reportedKeywordRef.current === trimmed) return;
    reportedKeywordRef.current = trimmed;
    sendBeacon({ type: 'search', q: trimmed, empty: (overview.data ?? []).length === 0 });
  }, [trimmed, beaconKeyword, overview.isSuccess, overview.data]);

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

  const tabs = [
    { key: 'all', label: t('search.tabAll'), to: typeUrl(), active: type === undefined },
    ...groups.map((group) => ({
      key: group.entityType,
      label: `${t(ENTITY_TYPE_LABEL_KEYS[group.entityType])} ${group.total.toLocaleString(locale)}`,
      to: typeUrl(group.entityType),
      active: type === group.entityType,
    })),
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="font-display text-2xl font-bold leading-tight text-gold sm:text-3xl">
          {t('search.title')}
        </h1>
      </div>

      <div className="max-w-md">
        <TextInput
          type="search"
          icon={<Search size={14} aria-hidden="true" />}
          aria-label={t('search.keywordLabel')}
          value={keyword}
          onChange={(event) => {
            const next = event.target.value;
            setParams(next ? { q: next } : {}, { replace: true });
          }}
          placeholder={t('search.keywordPlaceholder')}
        />
      </div>

      {trimmed === '' && (
        <div className="rounded-panel border border-dashed border-edge bg-panel/50 p-6 text-center text-sm text-ink-muted">
          {t('search.prompt')}
        </div>
      )}

      {trimmed !== '' && (overview.isPending || (type !== undefined && search.isPending)) && (
        <p className="text-sm text-ink-soft">{t('common.loading')}</p>
      )}

      {(overview.isError || search.isError) && <ErrorState message={t('search.failed')} />}

      {groups.length > 0 && <Tabs items={tabs} label={t('search.tabsLabel')} />}

      {trimmed !== '' && overview.isSuccess && groups.length === 0 && (
        <EmptyState title={t('search.empty')} />
      )}

      {type === undefined &&
        groups.map((group) => (
          <Section
            key={group.entityType}
            title={t(ENTITY_TYPE_LABEL_KEYS[group.entityType])}
            count={tn('search.groupTotal', group.total)}
            action={
              group.total > group.items.length ? (
                <Link
                  to={typeUrl(group.entityType)}
                  className="font-medium text-gold transition-colors hover:text-gold-bright"
                >
                  {t('search.more')}
                </Link>
              ) : undefined
            }
          >
            <HitTable hits={group.items} showType={false} />
          </Section>
        ))}

      {type !== undefined && search.data && search.data.items.length === 0 && (
        <EmptyState title={t('search.empty')} />
      )}

      {type !== undefined && search.data && search.data.items.length > 0 && (
        <div className="space-y-4">
          <p className="text-xs text-ink-soft">
            {t('search.hitTotal', {
              count: search.data.total.toLocaleString(locale),
              page: search.data.page,
              pages: totalPages,
            })}
          </p>
          <HitTable hits={search.data.items} showType={false} />

          {search.data.total > PAGINATION.defaultPageSize && (
            <Pagination page={page} totalPages={totalPages} onChange={goToPage} />
          )}
        </div>
      )}
    </section>
  );
}
