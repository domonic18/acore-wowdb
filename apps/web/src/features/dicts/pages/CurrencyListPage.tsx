import { PAGINATION } from '@acore-wowdb/shared';

import { DictLink } from '../../../components/DictLink';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { usePageTitle } from '../../../lib/use-page-title';
import { CategorySidebar, CategoryRef } from '../components/CategorySidebar';
import { Dash } from '../components/DictDetailFrame';
import { DictFilterBar } from '../components/DictFilterBar';
import { DictListLayout, DictTable, TD_CLASS, TR_CLASS } from '../components/DictListLayout';
import { useCurrencies, useCurrencyCategories } from '../hooks';
import { useListUrlState } from '../../../lib/list-url-state';
import { parseBoundedInt, parsePage } from '../../../lib/url-params';

export function CurrencyListPage() {
  const { t, tn } = useLocale();
  usePageTitle(t('dicts.currencies.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const q = params.get('q') ?? '';
  const categoryValue = params.get('category') ?? '';
  const page = parsePage(params.get('page'));
  const categoryId = parseBoundedInt(categoryValue, 1, 255);

  const { data: categories } = useCurrencyCategories();
  const { data, isPending, isError } = useCurrencies({
    q: q.trim() || undefined,
    category: categoryId,
    page,
    pageSize: PAGINATION.defaultPageSize,
  });

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;

  return (
    <DictListLayout
      title={t('dicts.currencies.dbTitle')}
      summary={
        data
          ? tn('dicts.currencies.summary', data.total, { page: data.page, pages: totalPages })
          : undefined
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data ? data.items.length === 0 : false}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
      sidebar={
        categories && (
          <CategorySidebar
            title={t('dicts.currencies.categories')}
            categories={categories.categories}
            activeId={categoryId ?? null}
            onSelect={(nextId) => update({ q, category: nextId === null ? '' : String(nextId) })}
          />
        )
      }
      filter={
        <DictFilterBar
          q={q}
          onQChange={(value) => update({ q: value, category: categoryValue })}
          onReset={reset}
        />
      }
    >
      <DictTable
        columns={[
          t('dicts.currencies.col.name'),
          t('dicts.currencies.col.category'),
          t('dicts.currencies.col.item'),
        ]}
      >
        {data?.items.map((currency) => (
          <tr key={currency.id} className={TR_CLASS}>
            <td className={`${TD_CLASS} text-ink`}>
              <DictLink
                type="currency"
                id={currency.id}
                nameZh={currency.nameZh}
                nameEn={currency.nameEn}
                icon={currency.icon}
                showIcon
              />
              <span className="ml-2 font-mono text-ink-muted">#{currency.id}</span>
            </td>
            <td className={TD_CLASS}>
              <CategoryRef
                listPath="/currencies"
                categoryId={currency.categoryId}
                nameZh={currency.categoryNameZh}
                nameEn={currency.categoryNameEn}
              />
            </td>
            <td className={TD_CLASS}>
              {currency.itemId > 0 ? (
                <ItemLink id={currency.itemId} nameZh={`#${currency.itemId}`} quality={1} />
              ) : (
                <Dash />
              )}
            </td>
          </tr>
        ))}
      </DictTable>
    </DictListLayout>
  );
}
