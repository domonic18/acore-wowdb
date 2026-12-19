import {
  formatPercent,
  PAGINATION,
  type ItemSource,
  type PaginatedResult,
  type SourceType,
} from '@acore-wowdb/shared';

import { Pager } from '../../../components/Pager';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { Section } from '../../../components/ui/Section';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { ItemSourceRef } from './ItemSourceRef';

const SOURCE_LABEL_KEYS: Readonly<Partial<Record<SourceType, MessageKey>>> = {
  drop: 'items.source.drop',
  vendor: 'items.source.vendor',
  quest: 'items.source.quest',
  craft: 'items.source.craft',
  achievement: 'items.source.achievement',
  container: 'items.source.container',
  mining: 'items.source.mining',
  herbalism: 'items.source.herbalism',
  fishing: 'items.source.fishing',
};

export function ItemSourcesSection({
  sources,
  pending,
  totalPages,
  onPageChange,
}: {
  readonly sources: PaginatedResult<ItemSource> | undefined;
  readonly pending: boolean;
  readonly totalPages: number;
  readonly onPageChange: (page: number) => void;
}) {
  const { locale, t } = useLocale();
  return (
    <Section
      title={t('items.detail.sources')}
      count={
        sources && t('items.detail.sourcesTotal', { count: sources.total.toLocaleString(locale) })
      }
    >
      {pending && <p className="text-sm text-ink-soft">{t('items.detail.sourcesLoading')}</p>}
      {sources && sources.items.length === 0 && (
        <p className="text-sm text-ink-muted">{t('items.detail.sourcesEmpty')}</p>
      )}
      {sources && sources.items.length > 0 && (
        <>
          <DataTable
            wrapperClassName="rounded-md shadow-none"
            columns={[
              { label: t('items.detail.sourcesCol.name') },
              { label: t('items.detail.sourcesCol.type') },
              { label: t('items.detail.sourcesCol.level'), align: 'right' },
              { label: t('items.detail.sourcesCol.chance'), align: 'right' },
            ]}
          >
            {sources.items.map((src) => (
              <tr
                key={`${src.sourceType}:${src.refType}:${src.refId}:${src.difficultyTag}`}
                className={TR_CLASS}
              >
                <td className={TD_NAME_CLASS}>
                  <ItemSourceRef src={src} />
                  <span className="ml-2 font-mono text-xs text-ink-muted">#{src.refId}</span>
                </td>
                <td className={TD_CLASS}>
                  {SOURCE_LABEL_KEYS[src.sourceType]
                    ? t(SOURCE_LABEL_KEYS[src.sourceType] as MessageKey)
                    : src.sourceType}
                </td>
                <td className={`${TD_CLASS} text-right font-mono`}>
                  {src.refLevel > 0 ? src.refLevel : '—'}
                </td>
                <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                  {src.dropChance !== null ? formatPercent(src.dropChance) : '—'}
                </td>
              </tr>
            ))}
          </DataTable>
          {sources.total > PAGINATION.defaultPageSize && (
            <Pager page={sources.page} totalPages={totalPages} onChange={onPageChange} />
          )}
        </>
      )}
    </Section>
  );
}
