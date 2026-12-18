import {
  getItemSetTypeName,
  ITEM_SET_SORT_VALUES,
  ITEM_SET_TYPES,
  PAGINATION,
  type ItemSetSort,
} from '@acore-wowdb/shared';

import { ClassIconRow } from '../../../components/ClassIcons';
import { DictLink } from '../../../components/DictLink';
import { classIdsOfMask, classLabel, PLAYER_CLASS_IDS } from '../../../lib/class-icons';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { useListUrlState } from '../../../lib/list-url-state';
import { parseBoundedInt, parseEnum, parseOptionalEnum, parsePage } from '../../../lib/url-params';
import { usePageTitle } from '../../../lib/use-page-title';
import { DictFilterBar } from '../components/DictFilterBar';
import { DictListLayout, DictTable, TD_CLASS, TR_CLASS } from '../components/DictListLayout';
import { useItemSets } from '../hooks';

const SORT_OPTIONS: readonly { value: ItemSetSort; labelKey: MessageKey }[] = [
  { value: 'id', labelKey: 'dicts.sort.idAsc' },
  { value: '-id', labelKey: 'dicts.sort.idDesc' },
  { value: 'name', labelKey: 'dicts.sort.nameAsc' },
  { value: '-name', labelKey: 'dicts.sort.nameDesc' },
  { value: 'ilvl', labelKey: 'dicts.sort.ilvlAsc' },
  { value: '-ilvl', labelKey: 'dicts.sort.ilvlDesc' },
];

export function ItemSetListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('dicts.itemSets.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const q = params.get('q') ?? '';
  const classValue = params.get('class') ?? '';
  const typeValue = params.get('setType') ?? '';
  const sort = parseEnum(params.get('sort'), ITEM_SET_SORT_VALUES, 'id' as ItemSetSort);
  const page = parsePage(params.get('page'));

  const classId = parseBoundedInt(classValue, 1, 11);
  const setType = parseOptionalEnum(typeValue, ITEM_SET_TYPES);

  const { data, isPending, isError } = useItemSets({
    q: q.trim() || undefined,
    class: classId,
    setType: setType ?? undefined,
    sort,
    page,
    pageSize: PAGINATION.defaultPageSize,
  });

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;
  const allClasses = t('dicts.itemSets.allClasses');
  const changeFilter = (patch: Record<string, string | undefined>) =>
    update({ q, class: classValue, setType: typeValue, sort, ...patch }, { sort: 'id' });

  return (
    <DictListLayout
      title={t('dicts.itemSets.dbTitle')}
      summary={
        data
          ? tn('dicts.itemSets.summary', data.total, { page: data.page, pages: totalPages })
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
          onQChange={(value) => changeFilter({ q: value })}
          onReset={reset}
          selects={[
            {
              label: t('dicts.itemSets.filter.class'),
              value: classValue,
              onChange: (value) => changeFilter({ class: value }),
              options: [
                { value: '', label: t('dicts.itemSets.filter.classAny') },
                ...PLAYER_CLASS_IDS.map((id) => ({
                  value: String(id),
                  label: classLabel(id, locale),
                })),
              ],
            },
            {
              label: t('dicts.itemSets.filter.type'),
              value: typeValue,
              onChange: (value) => changeFilter({ setType: value }),
              options: [
                { value: '', label: t('dicts.itemSets.filter.typeAny') },
                ...ITEM_SET_TYPES.map((type) => ({
                  value: type,
                  label: getItemSetTypeName(type, locale),
                })),
              ],
            },
            {
              label: t('dicts.filter.sort'),
              value: sort,
              onChange: (value) => changeFilter({ sort: value }),
              options: SORT_OPTIONS.map((opt) => ({ value: opt.value, label: t(opt.labelKey) })),
            },
          ]}
        />
      }
    >
      <DictTable
        columns={[
          t('dicts.itemSets.col.name'),
          t('dicts.itemSets.col.type'),
          t('dicts.itemSets.col.classes'),
          t('dicts.itemSets.col.pieces'),
          t('dicts.itemSets.col.ilvl'),
        ]}
      >
        {data?.items.map((set) => (
          <tr key={set.id} className={TR_CLASS}>
            <td className={`${TD_CLASS} text-ink`}>
              <DictLink id={set.id} nameEn={set.nameEn} nameZh={set.nameZh} type="item_set" />
              <span className="ml-2 font-mono text-ink-muted">#{set.id}</span>
            </td>
            <td className={TD_CLASS}>{getItemSetTypeName(set.setType, locale)}</td>
            <td className={TD_CLASS}>
              {classIdsOfMask(set.classMask).length === 0 ? (
                allClasses
              ) : (
                <ClassIconRow mask={set.classMask} />
              )}
            </td>
            <td className={TD_CLASS}>
              {t('dicts.itemSets.pieceCount', { count: set.pieceCount })}
            </td>
            <td className={TD_CLASS}>
              {set.minItemLevel === set.maxItemLevel
                ? set.minItemLevel
                : t('dicts.itemSets.ilvlRange', { min: set.minItemLevel, max: set.maxItemLevel })}
            </td>
          </tr>
        ))}
      </DictTable>
    </DictListLayout>
  );
}
