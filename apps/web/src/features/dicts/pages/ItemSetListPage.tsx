import {
  getAllowableClassLabels,
  getItemSetTypeName,
  ITEM_SET_SORT_VALUES,
  ITEM_SET_TYPES,
  type ItemSetSort,
} from '@acore-wowdb/shared';

import { DictLink } from '../../../components/DictLink';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { DictFilterBar } from '../components/DictFilterBar';
import { DictListLayout, DictTable, TD_CLASS, TR_CLASS } from '../components/DictListLayout';
import { useItemSets } from '../hooks';
import { classMaskText } from '../item-set-utils';
import { useListUrlState } from '../list-url-state';
import { parseBoundedInt, parseEnum, parseOptionalEnum, parsePage } from '../url-params';

const PAGE_SIZE = 20;

/** 玩家职业 ID 1–11（共享常量只给掩码名表，列表页按 ID 顺序展开） */
const PLAYER_CLASS_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11] as const;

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
    pageSize: PAGE_SIZE,
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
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
                  label: getAllowableClassLabels(1 << (id - 1), locale)[0] ?? String(id),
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
            <td className={`${TD_CLASS} text-[#e6e1d3]`}>
              <DictLink id={set.id} nameEn={set.nameEn} nameZh={set.nameZh} type="item_set" />
              <span className="ml-2 font-mono text-[#7d7a70]">#{set.id}</span>
            </td>
            <td className={TD_CLASS}>{getItemSetTypeName(set.setType, locale)}</td>
            <td className={TD_CLASS}>{classMaskText(set.classMask, locale, allClasses)}</td>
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
