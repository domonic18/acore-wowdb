import {
  formatSpellCastTime,
  getAllowableClassLabels,
  getSpellCategoryName,
  getSpellSchoolName,
  SPELL_SORT_VALUES,
  type SpellSort,
} from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { ActiveFilterBanner } from '../../../components/ActiveFilterBanner';
import { ListPageLayout } from '../../../components/ListPageLayout';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { LIST_SEPARATOR, pickText, useLocale } from '../../../lib/i18n';
import { findNavSkillLine } from '../../../lib/nav-data';
import { usePageTitle } from '../../../lib/use-page-title';
import {
  SpellFilterBar,
  type GlyphTypeValue,
  type SpellFilterValues,
} from '../components/SpellFilterBar';
import { useSpells } from '../hooks';

const PAGE_SIZE = 20;

function parseOptionalInt(raw: string | null | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
}

/** URL 里的 CSV 多选 → 去重数字列表；非法片段忽略 */
function parseIntList(raw: string): number[] {
  if (!raw) return [];
  const values = raw
    .split(',')
    .map((part) => parseOptionalInt(part.trim()))
    .filter((value): value is number => value !== undefined);
  return [...new Set(values)];
}

function parseGlyphType(raw: string | null): GlyphTypeValue {
  return raw === '1' || raw === '2' ? raw : '';
}

function parseSort(raw: string | null): SpellSort {
  if (raw && (SPELL_SORT_VALUES as readonly string[]).includes(raw)) {
    return raw as SpellSort;
  }
  return 'id';
}

export function SpellListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('spells.title'));
  const [params, setParams] = useSearchParams();

  const filterValues: SpellFilterValues = {
    q: params.get('q') ?? '',
    schoolValue: params.get('school') ?? '',
    classValue: params.get('class') ?? '',
    categoryValue: params.get('category') ?? '',
    skillLineValue: params.get('skillLineId') ?? '',
    glyphTypeValue: parseGlyphType(params.get('glyphType')),
    minLevel: params.get('minLevel') ?? '',
    maxLevel: params.get('maxLevel') ?? '',
    sort: parseSort(params.get('sort')),
  };

  const page = Math.max(1, parseOptionalInt(params.get('page')) ?? 1);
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
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError, refetch } = useSpells(queryParams);

  function updateFilters(patch: Partial<SpellFilterValues>) {
    const merged: SpellFilterValues = { ...filterValues, ...patch };
    const next = new URLSearchParams();
    if (merged.q) next.set('q', merged.q);
    if (merged.schoolValue) next.set('school', merged.schoolValue);
    if (merged.classValue) next.set('class', merged.classValue);
    if (merged.categoryValue) next.set('category', merged.categoryValue);
    if (merged.glyphTypeValue) next.set('glyphType', merged.glyphTypeValue);
    if (merged.minLevel) next.set('minLevel', merged.minLevel);
    if (merged.maxLevel) next.set('maxLevel', merged.maxLevel);
    if (merged.sort !== 'id') next.set('sort', merged.sort);
    // 技能线筛选不属于筛选栏控件，更新其他条件时原样保留
    if (merged.skillLineValue) next.set('skillLineId', merged.skillLineValue);
    setParams(next, { replace: true });
  }

  function resetFilters() {
    setParams({}, { replace: true });
  }

  function clearSkillLine() {
    const next = new URLSearchParams(params);
    next.delete('skillLineId');
    next.delete('page');
    setParams(next, { replace: true });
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
      title={t('spells.dbTitle')}
      summary={
        data ? tn('spells.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={
        <div className="space-y-3">
          <SpellFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />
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
      onClearFilters={resetFilters}
      page={page}
      totalPages={totalPages}
      onPageChange={goToPage}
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
