import {
  formatSpellCastTime,
  getAllowableClassLabels,
  getSpellCategoryName,
  getSpellSchoolName,
  SPELL_SORT_VALUES,
  type SpellSort,
} from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { SpellLink } from '../../../components/tooltip/SpellLink';
import { LIST_SEPARATOR, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { SpellFilterBar, type SpellFilterValues } from '../components/SpellFilterBar';
import { useSpells } from '../hooks';

const PAGE_SIZE = 20;

function parseOptionalInt(raw: string | null | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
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
    minLevel: params.get('minLevel') ?? '',
    maxLevel: params.get('maxLevel') ?? '',
    sort: parseSort(params.get('sort')),
  };

  const page = Math.max(1, parseOptionalInt(params.get('page')) ?? 1);
  const classNumber = parseOptionalInt(filterValues.classValue);

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    school: parseOptionalInt(filterValues.schoolValue),
    class: classNumber !== undefined ? [classNumber] : undefined,
    category: parseOptionalInt(filterValues.categoryValue),
    minLevel: parseOptionalInt(filterValues.minLevel),
    maxLevel: parseOptionalInt(filterValues.maxLevel),
    sort: filterValues.sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError } = useSpells(queryParams);

  function updateFilters(patch: Partial<SpellFilterValues>) {
    const merged: SpellFilterValues = { ...filterValues, ...patch };
    const next = new URLSearchParams();
    if (merged.q) next.set('q', merged.q);
    if (merged.schoolValue) next.set('school', merged.schoolValue);
    if (merged.classValue) next.set('class', merged.classValue);
    if (merged.categoryValue) next.set('category', merged.categoryValue);
    if (merged.minLevel) next.set('minLevel', merged.minLevel);
    if (merged.maxLevel) next.set('maxLevel', merged.maxLevel);
    if (merged.sort !== 'id') next.set('sort', merged.sort);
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
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold text-[#ffd100]">{t('spells.dbTitle')}</h1>
        {data && (
          <span className="text-xs text-[#a39f93]">
            {tn('spells.summary', data.total, { page: data.page, pages: totalPages })}
          </span>
        )}
      </div>

      <SpellFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />

      {isPending && <p className="py-6 text-sm text-[#a39f93]">{t('spells.loading')}</p>}

      {isError && (
        <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
          {t('spells.loadFailed')}
        </p>
      )}

      {data && data.items.length === 0 && (
        <p className="rounded border border-[#2a2d33] bg-[#12151a] p-6 text-center text-sm text-[#a39f93]">
          {t('spells.empty')}
        </p>
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
                  <th className="px-3 py-2.5">{t('spells.col.name')}</th>
                  <th className="px-3 py-2.5 text-right">{t('spells.col.level')}</th>
                  <th className="px-3 py-2.5">{t('spells.col.school')}</th>
                  <th className="px-3 py-2.5">{t('spells.col.category')}</th>
                  <th className="px-3 py-2.5">{t('spells.col.classes')}</th>
                  <th className="px-3 py-2.5">{t('spells.col.castTime')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((spell) => (
                  <tr
                    key={spell.id}
                    className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
                  >
                    <td className="px-3 py-2">
                      <SpellLink
                        id={spell.id}
                        nameZh={spell.nameZh}
                        nameEn={spell.nameEn}
                        rankZh={spell.rankZh}
                        schoolMask={spell.schoolMask}
                      />
                      <span className="ml-2 font-mono text-xs text-[#7d7a70]">#{spell.id}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#ffd100]">
                      {spell.spellLevel > 0 ? spell.spellLevel : '—'}
                    </td>
                    <td className="px-3 py-2 text-xs text-[#a39f93]">
                      {getSpellSchoolName(spell.schoolMask, locale) || '—'}
                    </td>
                    <td className="px-3 py-2 text-xs text-[#a39f93]">
                      {getSpellCategoryName(spell.categoryType, locale) || '—'}
                    </td>
                    <td className="px-3 py-2 text-xs text-[#a39f93]">
                      {getAllowableClassLabels(spell.classMask, locale).join(
                        LIST_SEPARATOR[locale],
                      ) || '—'}
                    </td>
                    <td className="px-3 py-2 text-xs text-[#a39f93]">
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
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
              className="cursor-pointer rounded border border-[#2a2d33] bg-[#12151a] px-3 py-1.5 hover:border-[#ffd100] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('common.prevPage')}
            </button>
            <span className="text-xs text-[#a39f93]">
              {t('common.pageStatus', { page: data.page, pages: totalPages })}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => goToPage(page + 1)}
              className="cursor-pointer rounded border border-[#2a2d33] bg-[#12151a] px-3 py-1.5 hover:border-[#ffd100] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('common.nextPage')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
