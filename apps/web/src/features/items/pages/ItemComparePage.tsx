import { useQueries } from '@tanstack/react-query';
import { GitCompareArrows, Trash2, X } from 'lucide-react';
import { Fragment } from 'react';
import { Link, useSearchParams } from 'react-router';

import { Badge } from '../../../components/ui/Badge';
import { Button, IconButton, buttonClass } from '../../../components/ui/Button';
import { DetailLoading } from '../../../components/ui/DetailStatus';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorState } from '../../../components/ui/ErrorState';
import { ItemIcon } from '../../../components/ItemIcon';
import { PageHeader } from '../../../components/ui/PageHeader';
import { DataTable, TD_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { cn } from '../../../lib/cn';
import {
  clearCompare,
  COMPARE_MAX_ITEMS,
  removeCompareItem,
  setCompareBaseline,
} from '../../../lib/compare';
import { useEntityName, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { fetchItemDetail } from '../api';
import { buildCompareSections } from '../compare-model';

const POSITIVE_INT = /^[1-9]\d*$/;

/** URL `ids=1,2,3`：忽略非法 / 重复项并截断到上限，保证不会因手工拼 URL 放大请求数 */
function parseIds(raw: string | null): number[] {
  if (!raw) return [];
  const result: number[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!POSITIVE_INT.test(trimmed)) continue;
    const id = Number(trimmed);
    if (!Number.isSafeInteger(id) || result.includes(id)) continue;
    result.push(id);
    if (result.length >= COMPARE_MAX_ITEMS) break;
  }
  return result;
}

function CompareColumnHeader({
  item,
  isBaseline,
  onSetBaseline,
  onRemove,
}: {
  readonly item: {
    readonly id: number;
    readonly nameZh: string;
    readonly nameEn: string;
    readonly icon: string;
    readonly quality: number;
    readonly itemLevel: number;
  };
  readonly isBaseline: boolean;
  readonly onSetBaseline: () => void;
  readonly onRemove: () => void;
}) {
  const { t } = useLocale();
  const name = useEntityName(item.nameZh, item.nameEn);
  return (
    <div className="flex min-w-[170px] flex-col gap-1.5">
      <div className="flex items-start gap-2">
        <ItemIcon icon={item.icon} name={name.primary} quality={item.quality} size="md" />
        <div className="min-w-0 space-y-1">
          <ItemLink id={item.id} nameZh={item.nameZh} nameEn={item.nameEn} quality={item.quality} />
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[11px] font-normal text-ink-muted">
              {t('compare.ilvlShort', { ilvl: item.itemLevel })}
            </span>
            {isBaseline && <Badge tone="gold">{t('compare.baseline')}</Badge>}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-1">
        {!isBaseline && (
          <Button variant="ghost" size="sm" onClick={onSetBaseline}>
            {t('compare.setBaseline')}
          </Button>
        )}
        <IconButton aria-label={t('compare.removeItem', { name: name.primary })} onClick={onRemove}>
          <X size={12} aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  );
}

export function ItemComparePage() {
  const { locale, t } = useLocale();
  usePageTitle(t('compare.pageTitle'));
  const [params, setParams] = useSearchParams();
  const ids = parseIds(params.get('ids'));

  const detailQueries = useQueries({
    queries: ids.map((id) => ({ queryKey: ['item', id], queryFn: () => fetchItemDetail(id) })),
  });
  const settled = detailQueries.every((query) => !query.isPending);
  const loaded = detailQueries
    .map((query) => query.data)
    .filter((detail): detail is NonNullable<typeof detail> => detail !== undefined);
  const failedIds = ids.filter((_, index) => detailQueries[index]?.isError === true);

  const sections = buildCompareSections(loaded, locale, t);

  function writeIds(nextIds: readonly number[]) {
    const next = new URLSearchParams(params);
    if (nextIds.length === 0) next.delete('ids');
    else next.set('ids', nextIds.join(','));
    setParams(next, { replace: true });
  }

  function removeId(id: number) {
    writeIds(ids.filter((existing) => existing !== id));
    removeCompareItem(id);
  }

  function makeBaseline(id: number) {
    writeIds([id, ...ids.filter((existing) => existing !== id)]);
    setCompareBaseline(id);
  }

  function clearAll() {
    clearCompare();
    writeIds([]);
  }

  function retryFailed() {
    detailQueries.forEach((query) => {
      if (query.isError) void query.refetch();
    });
  }

  return (
    <section className="space-y-5">
      <PageHeader
        breadcrumbs={[{ label: t('items.title'), to: '/items' }, { label: t('compare.pageTitle') }]}
        icon={
          <span
            aria-hidden="true"
            className="flex h-12 w-12 items-center justify-center rounded-md border border-gold/40 bg-panel text-gold"
          >
            <GitCompareArrows size={22} />
          </span>
        }
        title={t('compare.pageTitle')}
        subtitle={loaded.length > 0 ? t('compare.subtitle', { count: loaded.length }) : undefined}
        actions={
          loaded.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={clearAll}>
              <Trash2 size={12} aria-hidden="true" />
              {t('compare.clearAll')}
            </Button>
          ) : undefined
        }
      />

      {ids.length === 0 ? (
        <EmptyState
          title={t('compare.emptyTitle')}
          description={t('compare.emptyDescription', { max: COMPARE_MAX_ITEMS })}
          action={
            <Link to="/items" className={buttonClass('primary', 'sm')}>
              {t('compare.browseItems')}
            </Link>
          }
        />
      ) : !settled ? (
        <DetailLoading loadingKey="compare.loading" />
      ) : loaded.length === 0 ? (
        <ErrorState
          message={t('compare.loadFailed')}
          onRetry={retryFailed}
          retryLabel={t('common.retry')}
        />
      ) : (
        <>
          {failedIds.length > 0 && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 rounded-md border border-danger-edge bg-danger-bg px-3 py-2 text-xs text-danger"
            >
              <span>{t('compare.failedNotice')}</span>
              {failedIds.map((id) => (
                <span
                  key={id}
                  className="inline-flex items-center gap-1 rounded border border-danger-edge px-1.5 py-0.5"
                >
                  {t('compare.itemFailed', { id })}
                  <IconButton
                    aria-label={t('compare.removeItemById', { id })}
                    onClick={() => removeId(id)}
                  >
                    <X size={12} aria-hidden="true" />
                  </IconButton>
                </span>
              ))}
            </div>
          )}

          <DataTable
            columns={[
              { label: t('compare.col.attribute') },
              ...loaded.map((item, index) => ({
                label: (
                  <CompareColumnHeader
                    item={item}
                    isBaseline={index === 0}
                    onSetBaseline={() => makeBaseline(item.id)}
                    onRemove={() => removeId(item.id)}
                  />
                ),
              })),
            ]}
          >
            {sections.map((section) => (
              <Fragment key={section.key}>
                <tr className="border-b border-edge bg-panel-raised/60">
                  <th
                    scope="colgroup"
                    colSpan={loaded.length + 1}
                    className="px-3 py-2 text-left text-xs font-bold text-gold"
                  >
                    {section.title}
                  </th>
                </tr>
                {section.rows.map((row) => (
                  <tr key={row.key} className={TR_CLASS}>
                    <th
                      scope="row"
                      className="px-3 py-2 text-left text-xs font-medium whitespace-nowrap text-ink-soft"
                    >
                      {row.label}
                    </th>
                    {row.cells.map((cell, index) => {
                      const delta = row.deltas[index] ?? null;
                      return (
                        <td
                          key={loaded[index]?.id ?? index}
                          className={cn(
                            TD_CLASS,
                            index === 0 && 'bg-panel-raised/30',
                            row.differs[index] && 'bg-gold/5 text-ink',
                          )}
                        >
                          <span className={row.kind === 'number' ? 'font-mono' : undefined}>
                            {cell}
                          </span>
                          {delta !== null && (
                            <span
                              className={cn(
                                'ml-1.5 font-mono text-[11px]',
                                row.deltaTones[index] === 'positive'
                                  ? 'text-success'
                                  : 'text-danger',
                              )}
                            >
                              ({delta})
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </DataTable>
        </>
      )}
    </section>
  );
}
