import { PAGINATION, type ItemContainedIn, type PaginatedResult } from '@acore-wowdb/shared';

import { DropsTable } from '../../../components/DropsTable';
import { Pager } from '../../../components/Pager';
import { Section } from '../../../components/ui/Section';
import { useLocale } from '../../../lib/i18n';

export function ItemContainedInSection({
  containedIn,
  totalPages,
  onPageChange,
}: {
  readonly containedIn: PaginatedResult<ItemContainedIn> | undefined;
  readonly totalPages: number;
  readonly onPageChange: (page: number) => void;
}) {
  const { t, tn } = useLocale();
  if (!containedIn || containedIn.total === 0) return null;
  return (
    <Section
      title={t('items.detail.containedIn')}
      count={tn('items.detail.containedInTotal', containedIn.total)}
    >
      {containedIn.items.length > 0 && (
        <>
          <DropsTable drops={containedIn.items} hideLootMode nameLabelKey="common.col.container" />
          {containedIn.total > PAGINATION.defaultPageSize && (
            <Pager page={containedIn.page} totalPages={totalPages} onChange={onPageChange} />
          )}
        </>
      )}
    </Section>
  );
}
