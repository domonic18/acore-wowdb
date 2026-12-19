import {
  getItemClassName,
  getItemSubText,
  getQualityName,
  ITEM_SIDES,
  ITEM_SORT_VALUES,
  PAGINATION,
} from '@acore-wowdb/shared';

import { CompareToggleButton } from '../../../components/CompareToggleButton';
import { ListPageLayout } from '../../../components/ListPageLayout';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { useListUrlState } from '../../../lib/list-url-state';
import { qualityColor } from '../../../lib/quality';
import {
  parseEnum,
  parseIntList,
  parseOptionalEnum,
  parseOptionalInt,
  parsePage,
} from '../../../lib/url-params';
import { usePageTitle } from '../../../lib/use-page-title';
import { ItemFilterBar, type ItemFilterValues } from '../components/ItemFilterBar';
import { useItems } from '../hooks';

export function ItemListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('items.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const filterValues: ItemFilterValues = {
    q: params.get('q') ?? '',
    classValue: params.get('class') ?? '',
    subclassValue: params.get('subclass') ?? '',
    glyphTypeValue: parseOptionalEnum(params.get('glyphType'), ['1', '2']) ?? '',
    qualityValues: parseIntList(params.get('quality')),
    slotValues: parseIntList(params.get('slot')),
    minIlvl: params.get('minIlvl') ?? '',
    maxIlvl: params.get('maxIlvl') ?? '',
    minReqLevel: params.get('minReqLevel') ?? '',
    maxReqLevel: params.get('maxReqLevel') ?? '',
    sideValue: parseEnum(params.get('side'), ITEM_SIDES, ''),
    sort: parseEnum(params.get('sort'), ITEM_SORT_VALUES, '-ilvl'),
  };

  const page = parsePage(params.get('page'));

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    class: parseOptionalInt(filterValues.classValue),
    subclass: (() => {
      const list = parseIntList(filterValues.subclassValue);
      return list.length > 0 ? list : undefined;
    })(),
    glyphType: filterValues.glyphTypeValue === '' ? undefined : Number(filterValues.glyphTypeValue),
    quality: filterValues.qualityValues.length > 0 ? [...filterValues.qualityValues] : undefined,
    slot: filterValues.slotValues.length > 0 ? [...filterValues.slotValues] : undefined,
    minIlvl: parseOptionalInt(filterValues.minIlvl),
    maxIlvl: parseOptionalInt(filterValues.maxIlvl),
    minReqLevel: parseOptionalInt(filterValues.minReqLevel),
    maxReqLevel: parseOptionalInt(filterValues.maxReqLevel),
    side: filterValues.sideValue || undefined,
    sort: filterValues.sort,
    page,
    pageSize: PAGINATION.defaultPageSize,
  };

  const { data, isPending, isError, refetch } = useItems(queryParams);

  function updateFilters(patch: Partial<ItemFilterValues>) {
    const merged: ItemFilterValues = { ...filterValues, ...patch };
    update(
      {
        q: merged.q,
        class: merged.classValue,
        subclass: merged.subclassValue,
        glyphType: merged.glyphTypeValue,
        quality: merged.qualityValues.length > 0 ? merged.qualityValues.join(',') : undefined,
        slot: merged.slotValues.length > 0 ? merged.slotValues.join(',') : undefined,
        minIlvl: merged.minIlvl,
        maxIlvl: merged.maxIlvl,
        minReqLevel: merged.minReqLevel,
        maxReqLevel: merged.maxReqLevel,
        side: merged.sideValue,
        sort: merged.sort,
      },
      { sort: '-ilvl' },
    );
  }

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;

  return (
    <ListPageLayout
      title={t('items.dbTitle')}
      summary={
        data ? tn('items.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={<ItemFilterBar values={filterValues} onChange={updateFilters} onReset={reset} />}
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('items.loading')}
      errorText={t('items.loadFailed')}
      emptyText={t('items.empty')}
      onRetry={() => void refetch()}
      onClearFilters={reset}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
    >
      {data && data.items.length > 0 && (
        <DataTable
          columns={[
            { label: t('items.col.name') },
            { label: t('items.col.typeSlot') },
            { label: t('items.col.ilvl'), align: 'right' },
            { label: t('items.col.reqLevel'), align: 'right' },
            { label: t('items.col.quality') },
            { label: t('compare.col.compare'), align: 'center' },
          ]}
        >
          {data.items.map((item) => {
            const subText =
              getItemSubText(item.itemClass, item.itemSubclass, item.inventoryType, locale) ||
              getItemClassName(item.itemClass, locale);

            return (
              <tr key={item.id} className={TR_CLASS}>
                <td className={TD_NAME_CLASS}>
                  <ItemLink
                    id={item.id}
                    nameZh={item.nameZh}
                    nameEn={item.nameEn}
                    quality={item.quality}
                    icon={item.icon}
                    showIcon
                  />
                </td>
                <td className={TD_CLASS}>{subText || '—'}</td>
                <td className={`${TD_CLASS} text-right font-mono text-gold`}>{item.itemLevel}</td>
                <td className={`${TD_CLASS} text-right font-mono`}>
                  {item.requiredLevel > 0 ? item.requiredLevel : '—'}
                </td>
                <td className={TD_CLASS} style={{ color: qualityColor(item.quality) }}>
                  {getQualityName(item.quality, locale)}
                </td>
                <td className={TD_CLASS}>
                  <CompareToggleButton
                    item={{
                      id: item.id,
                      nameZh: item.nameZh,
                      nameEn: item.nameEn,
                      icon: item.icon,
                      quality: item.quality,
                      inventoryType: item.inventoryType,
                    }}
                  />
                </td>
              </tr>
            );
          })}
        </DataTable>
      )}
    </ListPageLayout>
  );
}
