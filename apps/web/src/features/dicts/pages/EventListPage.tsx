import { formatDuration, PAGINATION } from '@acore-wowdb/shared';

import { DictLink } from '../../../components/DictLink';
import { useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { usePageTitle } from '../../../lib/use-page-title';
import { Dash } from '../components/DictDetailFrame';
import { DictFilterBar } from '../components/DictFilterBar';
import { DictListLayout, DictTable, TD_CLASS, TR_CLASS } from '../components/DictListLayout';
import { useEvents } from '../hooks';
import { useListUrlState } from '../../../lib/list-url-state';
import { parsePage } from '../../../lib/url-params';

export function EventListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('dicts.events.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const q = params.get('q') ?? '';
  const page = parsePage(params.get('page'));

  const { data, isPending, isError } = useEvents({
    q: q.trim() || undefined,
    page,
    pageSize: PAGINATION.defaultPageSize,
  });

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;

  return (
    <DictListLayout
      title={t('dicts.events.dbTitle')}
      summary={
        data
          ? tn('dicts.events.summary', data.total, { page: data.page, pages: totalPages })
          : undefined
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data ? data.items.length === 0 : false}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
      filter={<DictFilterBar q={q} onQChange={(value) => update({ q: value })} onReset={reset} />}
    >
      <DictTable
        columns={[
          t('dicts.events.col.name'),
          t('dicts.events.col.holiday'),
          t('dicts.events.col.description'),
          t('dicts.events.col.schedule'),
        ]}
      >
        {data?.items.map((event) => (
          <tr key={event.id} className={TR_CLASS}>
            <td className={`${TD_CLASS} text-ink`}>
              <DictLink
                type="event"
                id={event.id}
                nameZh={event.nameZh}
                nameEn={event.nameEn}
                icon={event.icon}
                showIcon
              />
              <span className="ml-2 font-mono text-ink-muted">#{event.id}</span>
            </td>
            <td className={`${TD_CLASS} font-mono`}>
              {event.holidayId > 0 ? `#${event.holidayId}` : <Dash />}
            </td>
            <td className={`${TD_CLASS} max-w-md truncate`}>{event.descriptionZh ?? <Dash />}</td>
            <td className={TD_CLASS}>
              {event.detail.occurrenceSec === 0
                ? t('dicts.events.once')
                : t('dicts.events.schedule', {
                    occurrence: formatDuration(event.detail.occurrenceSec * 1000, locale),
                    length: formatDuration(event.detail.lengthSec * 1000, locale),
                  })}
            </td>
          </tr>
        ))}
      </DictTable>
    </DictListLayout>
  );
}
