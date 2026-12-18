import {
  formatSpellCastTime,
  getAllowableClassLabels,
  getSpellCategoryName,
  getSpellSchoolName,
  PAGINATION,
  SPELL_SORT_VALUES,
} from '@acore-wowdb/shared';

import { ActiveFilterBanner } from '../../../components/ActiveFilterBanner';
import { ListPageLayout } from '../../../components/ListPageLayout';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { LIST_SEPARATOR, pickText, useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { useListUrlState } from '../../../lib/list-url-state';
import { findNavSkillLine } from '../../../lib/nav-data';
import {
  parseEnum,
  parseIntList,
  parseOptionalEnum,
  parseOptionalInt,
  parsePage,
} from '../../../lib/url-params';
import { usePageTitle } from '../../../lib/use-page-title';
import { SpellFilterBar, type SpellFilterValues } from '../components/SpellFilterBar';
import { useSpells } from '../hooks';

export function SpellListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('spells.title'));
  const { params, update, reset, setPage, remove } = useListUrlState();

  const filterValues: SpellFilterValues = {
    q: params.get('q') ?? '',
    schoolValue: params.get('school') ?? '',
    classValue: params.get('class') ?? '',
    categoryValue: params.get('category') ?? '',
    skillLineValue: params.get('skillLineId') ?? '',
    glyphTypeValue: parseOptionalEnum(params.get('glyphType'), ['1', '2']) ?? '',
    minLevel: params.get('minLevel') ?? '',
    maxLevel: params.get('maxLevel') ?? '',
    sort: parseEnum(params.get('sort'), SPELL_SORT_VALUES, 'id'),
  };

  const page = parsePage(params.get('page'));
  const classNumber = parseOptionalInt(filterValues.classValue);
  const skillLineIds = parseIntList(filterValues.skillLineValue);
  const skillLineName =
    skillLineIds.length > 0
      ? skillLineIds
          .map((id) => {
            const line = findNavSkillLine(id);
            return line === undefined ? `#${id}` : pickText(line.label, locale);
          })
          .join(' / ')
      : '';

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    school: parseOptionalInt(filterValues.schoolValue),
    class: classNumber !== undefined ? [classNumber] : undefined,
    category: parseOptionalInt(filterValues.categoryValue),
    skillLineId: skillLineIds.length > 0 ? skillLineIds : undefined,
    glyphType: filterValues.glyphTypeValue === '' ? undefined : Number(filterValues.glyphTypeValue),
    minLevel: parseOptionalInt(filterValues.minLevel),
    maxLevel: parseOptionalInt(filterValues.maxLevel),
    sort: filterValues.sort,
    page,
    pageSize: PAGINATION.defaultPageSize,
  };

  const { data, isPending, isError, refetch } = useSpells(queryParams);

  function updateFilters(patch: Partial<SpellFilterValues>) {
    const merged: SpellFilterValues = { ...filterValues, ...patch };
    update(
      {
        q: merged.q,
        school: merged.schoolValue,
        class: merged.classValue,
        category: merged.categoryValue,
        glyphType: merged.glyphTypeValue,
        minLevel: merged.minLevel,
        maxLevel: merged.maxLevel,
        sort: merged.sort,
        // 技能线筛选不属于筛选栏控件，更新其他条件时原样保留
        skillLineId: merged.skillLineValue,
      },
      { sort: 'id' },
    );
  }

  function clearSkillLine() {
    remove(['skillLineId']);
  }

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;

  return (
    <ListPageLayout
      title={t('spells.dbTitle')}
      summary={
        data ? tn('spells.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={
        <div className="space-y-3">
          <SpellFilterBar values={filterValues} onChange={updateFilters} onReset={reset} />
          {skillLineName !== '' && (
            <ActiveFilterBanner
              text={t('spells.skillLineFilter', { line: skillLineName })}
              onClear={clearSkillLine}
              clearLabel={t('spells.skillLineFilterClear')}
            />
          )}
        </div>
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('spells.loading')}
      errorText={t('spells.loadFailed')}
      emptyText={t('spells.empty')}
      onRetry={() => void refetch()}
      onClearFilters={reset}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
    >
      {data && data.items.length > 0 && (
        <DataTable
          columns={[
            { label: t('spells.col.name') },
            { label: t('spells.col.level'), align: 'right' },
            { label: t('spells.col.school') },
            { label: t('spells.col.category') },
            { label: t('spells.col.classes') },
            { label: t('spells.col.castTime') },
          ]}
        >
          {data.items.map((spell) => (
            <tr key={spell.id} className={TR_CLASS}>
              <td className={TD_NAME_CLASS}>
                <SpellLink
                  id={spell.id}
                  nameZh={spell.nameZh}
                  nameEn={spell.nameEn}
                  rankZh={spell.rankZh}
                  schoolMask={spell.schoolMask}
                />
                <span className="ml-2 font-mono text-xs text-ink-muted">#{spell.id}</span>
              </td>
              <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                {spell.spellLevel > 0 ? spell.spellLevel : '—'}
              </td>
              <td className={TD_CLASS}>{getSpellSchoolName(spell.schoolMask, locale) || '—'}</td>
              <td className={TD_CLASS}>
                {getSpellCategoryName(spell.categoryType, locale) || '—'}
              </td>
              <td className={TD_CLASS}>
                {getAllowableClassLabels(spell.classMask, locale).join(LIST_SEPARATOR[locale]) ||
                  '—'}
              </td>
              <td className={TD_CLASS}>
                {formatSpellCastTime(
                  {
                    castTimeMs: spell.castTimeMs,
                    channeled: false,
                    replacesAutoHit: false,
                    requiresAmmo: false,
                    powerType: 0,
                    powerCost: 0,
                  },
                  locale,
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </ListPageLayout>
  );
}
