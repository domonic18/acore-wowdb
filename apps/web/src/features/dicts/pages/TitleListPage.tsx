import { getSideName, PAGINATION } from '@acore-wowdb/shared';

import { DictLink } from '../../../components/DictLink';
import { useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { usePageTitle } from '../../../lib/use-page-title';
import { Dash } from '../components/DictDetailFrame';
import { DictFilterBar } from '../components/DictFilterBar';
import { DictListLayout, DictTable, TD_CLASS, TR_CLASS } from '../components/DictListLayout';
import { useTitles } from '../hooks';
import { useListUrlState } from '../../../lib/list-url-state';
import { parseBoundedInt, parsePage } from '../../../lib/url-params';

const SIDE_VALUES = [0, 1, 2, 3] as const;

export function TitleListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('dicts.titles.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const q = params.get('q') ?? '';
  const sideValue = params.get('side') ?? '';
  const page = parsePage(params.get('page'));
  const side = parseBoundedInt(sideValue, 0, 3);

  const { data, isPending, isError } = useTitles({
    q: q.trim() || undefined,
    side,
    page,
    pageSize: PAGINATION.defaultPageSize,
  });

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;

  return (
    <DictListLayout
      title={t('dicts.titles.dbTitle')}
      summary={
        data
          ? tn('dicts.titles.summary', data.total, { page: data.page, pages: totalPages })
          : undefined
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data ? data.items.length === 0 : false}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
      filter={
        <DictFilterBar
          q={q}
          onQChange={(value) => update({ q: value, side: sideValue })}
          onReset={reset}
          selects={[
            {
              label: t('dicts.filter.side'),
              value: sideValue,
              onChange: (value) => update({ q, side: value }),
              options: [
                { value: '', label: t('dicts.filter.sideAny') },
                ...SIDE_VALUES.map((value) => ({
                  value: String(value),
                  label: getSideName(value, locale),
                })),
              ],
            },
          ]}
        />
      }
    >
      <DictTable
        columns={[
          t('dicts.titles.col.male'),
          t('dicts.titles.col.female'),
          t('dicts.titles.col.side'),
        ]}
      >
        {data?.items.map((title) => (
          <tr key={title.id} className={TR_CLASS}>
            <td className={`${TD_CLASS} text-ink`}>
              <DictLink
                type="title"
                id={title.id}
                nameZh={title.nameMaleZh}
                nameEn={title.nameEn}
              />
              <span className="ml-2 font-mono text-ink-muted">#{title.id}</span>
            </td>
            <td className={TD_CLASS}>
              {title.nameFemaleZh !== '' && title.nameFemaleZh !== title.nameMaleZh ? (
                title.nameFemaleZh
              ) : (
                <Dash />
              )}
            </td>
            <td className={TD_CLASS}>{getSideName(title.side, locale) || '—'}</td>
          </tr>
        ))}
      </DictTable>
    </DictListLayout>
  );
}
