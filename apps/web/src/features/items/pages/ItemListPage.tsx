import {
  ITEM_SIDES,
  ITEM_SORT_VALUES,
  getItemClassName,
  getQualityName,
  getItemSubText,
  type ItemSide,
  type ItemSort,
} from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { CompareToggleButton } from '../../../components/CompareToggleButton';
import { ListPageLayout } from '../../../components/ListPageLayout';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { useLocale } from '../../../lib/i18n';
import { qualityColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import {
  ItemFilterBar,
  type GlyphTypeValue,
  type ItemFilterValues,
} from '../components/ItemFilterBar';
import { useItems } from '../hooks';

const PAGE_SIZE = 20;

function parseOptionalInt(raw: string | null): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
}

/** URL 里的 CSV 多选（quality=4,5）→ 去重数字列表；非法片段忽略 */
function parseIntList(raw: string | null): number[] {
  if (!raw) return [];
  const values = raw
    .split(',')
    .map((part) => parseOptionalInt(part.trim()))
    .filter((value): value is number => value !== undefined);
  return [...new Set(values)];
}

function parseSort(raw: string | null): ItemSort {
  if (raw && (ITEM_SORT_VALUES as readonly string[]).includes(raw)) {
    return raw as ItemSort;
  }
  return '-ilvl';
}

function parseSide(raw: string | null): ItemSide | '' {
  return raw && (ITEM_SIDES as readonly string[]).includes(raw) ? (raw as ItemSide) : '';
}

function parseGlyphType(raw: string | null): GlyphTypeValue {
  return raw === '1' || raw === '2' ? raw : '';
}

export function ItemListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('items.title'));
  const [params, setParams] = useSearchParams();

  const filterValues: ItemFilterValues = {
    q: params.get('q') ?? '',
    classValue: params.get('class') ?? '',
    subclassValue: params.get('subclass') ?? '',
    glyphTypeValue: parseGlyphType(params.get('glyphType')),
    qualityValues: parseIntList(params.get('quality')),
    slotValues: parseIntList(params.get('slot')),
    minIlvl: params.get('minIlvl') ?? '',
    maxIlvl: params.get('maxIlvl') ?? '',
    minReqLevel: params.get('minReqLevel') ?? '',
    maxReqLevel: params.get('maxReqLevel') ?? '',
    sideValue: parseSide(params.get('side')),
    sort: parseSort(params.get('sort')),
  };

  const page = Math.max(1, parseOptionalInt(params.get('page')) ?? 1);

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
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError, refetch } = useItems(queryParams);

  function updateFilters(patch: Partial<ItemFilterValues>) {
    const merged: ItemFilterValues = { ...filterValues, ...patch };
    const next = new URLSearchParams();
    if (merged.q) next.set('q', merged.q);
    if (merged.classValue) next.set('class', merged.classValue);
    if (merged.subclassValue) next.set('subclass', merged.subclassValue);
    if (merged.glyphTypeValue) next.set('glyphType', merged.glyphTypeValue);
    if (merged.qualityValues.length > 0) next.set('quality', merged.qualityValues.join(','));
    if (merged.slotValues.length > 0) next.set('slot', merged.slotValues.join(','));
    if (merged.minIlvl) next.set('minIlvl', merged.minIlvl);
    if (merged.maxIlvl) next.set('maxIlvl', merged.maxIlvl);
    if (merged.minReqLevel) next.set('minReqLevel', merged.minReqLevel);
    if (merged.maxReqLevel) next.set('maxReqLevel', merged.maxReqLevel);
    if (merged.sideValue) next.set('side', merged.sideValue);
    if (merged.sort !== '-ilvl') next.set('sort', merged.sort);
    setParams(next, { replace: true });
  }

  function resetFilters() {
    setParams({}, { replace: true });
  }

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) {
      next.delete('page');
    } else {
      next.set('page', String(nextPage));
    }
    setParams(next);
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <ListPageLayout
      title={t('items.dbTitle')}
      summary={
        data ? tn('items.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={
        <ItemFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('items.loading')}
      errorText={t('items.loadFailed')}
      emptyText={t('items.empty')}
      onRetry={() => void refetch()}
      onClearFilters={resetFilters}
      page={page}
      totalPages={totalPages}
      onPageChange={goToPage}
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
