import { PAGINATION, SKILL_SORT_VALUES, type SkillSort } from '@acore-wowdb/shared';

import { DictLink } from '../../../components/DictLink';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { usePageTitle } from '../../../lib/use-page-title';
import { CategorySidebar, CategoryRef } from '../components/CategorySidebar';
import { DictFilterBar } from '../components/DictFilterBar';
import { DictListLayout, DictTable, TD_CLASS, TR_CLASS } from '../components/DictListLayout';
import { useSkillCategories, useSkills } from '../hooks';
import { useListUrlState } from '../../../lib/list-url-state';
import { parseBoundedInt, parseEnum, parsePage } from '../../../lib/url-params';

const SORT_OPTIONS: readonly { value: SkillSort; labelKey: MessageKey }[] = [
  { value: 'id', labelKey: 'dicts.sort.idAsc' },
  { value: '-id', labelKey: 'dicts.sort.idDesc' },
  { value: 'name', labelKey: 'dicts.sort.nameAsc' },
  { value: '-name', labelKey: 'dicts.sort.nameDesc' },
];

export function SkillListPage() {
  const { t, tn } = useLocale();
  usePageTitle(t('dicts.skills.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const q = params.get('q') ?? '';
  const categoryValue = params.get('category') ?? '';
  const sort = parseEnum(params.get('sort'), SKILL_SORT_VALUES, 'id' as SkillSort);
  const page = parsePage(params.get('page'));
  const categoryId = parseBoundedInt(categoryValue, 1, 255);

  const { data: categories } = useSkillCategories();
  const { data, isPending, isError } = useSkills({
    q: q.trim() || undefined,
    category: categoryId,
    sort,
    page,
    pageSize: PAGINATION.defaultPageSize,
  });

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;
  const changeFilter = (patch: Record<string, string | undefined>) =>
    update({ q, category: categoryValue, sort, ...patch }, { sort: 'id' });

  return (
    <DictListLayout
      title={t('dicts.skills.dbTitle')}
      summary={
        data
          ? tn('dicts.skills.summary', data.total, { page: data.page, pages: totalPages })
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
            title={t('dicts.skills.categories')}
            categories={categories.categories}
            activeId={categoryId ?? null}
            onSelect={(nextId) => changeFilter({ category: nextId === null ? '' : String(nextId) })}
          />
        )
      }
      filter={
        <DictFilterBar
          q={q}
          onQChange={(value) => changeFilter({ q: value })}
          onReset={reset}
          selects={[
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
      <DictTable columns={[t('dicts.skills.col.name'), t('dicts.skills.col.category')]}>
        {data?.items.map((skill) => (
          <tr key={skill.id} className={TR_CLASS}>
            <td className={`${TD_CLASS} text-ink`}>
              <DictLink
                type="skill"
                id={skill.id}
                nameZh={skill.nameZh}
                nameEn={skill.nameEn}
                icon={skill.icon}
                showIcon
              />
              <span className="ml-2 font-mono text-ink-muted">#{skill.id}</span>
            </td>
            <td className={TD_CLASS}>
              <CategoryRef
                listPath="/skills"
                categoryId={skill.categoryId}
                nameZh={skill.categoryNameZh}
                nameEn={skill.categoryNameEn}
              />
            </td>
          </tr>
        ))}
      </DictTable>
    </DictListLayout>
  );
}
