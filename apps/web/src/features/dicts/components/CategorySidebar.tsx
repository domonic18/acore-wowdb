import type { AchievementCategory, CategoryCount } from '@acore-wowdb/shared';
import { Link } from 'react-router';

import { useEntityName, useLocale } from '../../../lib/i18n';

const SIDEBAR_CLASS = 'rounded border border-[#2a2d33] bg-[#12151a] p-4 lg:sticky lg:top-4';
const TITLE_CLASS = 'mb-2 text-xs font-bold uppercase tracking-wider text-[#a39f93]';
const ITEM_CLASS =
  'flex w-full cursor-pointer items-baseline justify-between gap-2 rounded px-2 py-1 text-left text-sm hover:bg-[#1e232b] hover:text-[#ffd100]';
const ACTIVE_CLASS = 'bg-[#1e232b] font-medium text-[#ffd100]';
const COUNT_CLASS = 'font-mono text-[11px] text-[#7d7a70]';

export interface CategorySidebarProps {
  readonly title: string;
  readonly activeId: number | null;
  readonly onSelect: (id: number | null) => void;
  readonly uncategorizedLabel?: string;
}

interface CategoryRowProps {
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly count: number;
  readonly activeId: number | null;
  readonly onSelect: (id: number | null) => void;
  readonly indent?: boolean;
}

function CategoryRow({ id, nameZh, nameEn, count, activeId, onSelect, indent }: CategoryRowProps) {
  const name = useEntityName(nameZh, nameEn);
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(activeId === id ? null : id)}
        aria-pressed={activeId === id}
        className={`${ITEM_CLASS} ${indent ? 'pl-5' : ''} ${activeId === id ? ACTIVE_CLASS : 'text-[#e6e1d3]'}`}
      >
        <span className="min-w-0 flex-1 truncate">
          {name.primary}
          {name.secondary !== '' && (
            <span className="ml-1.5 text-[11px] text-[#7d7a70]">{name.secondary}</span>
          )}
        </span>
        <span className={COUNT_CLASS}>{count.toLocaleString()}</span>
      </button>
    </li>
  );
}

/** 「全部分类」+ 平铺分类（专业 / 货币）：id=0 的未归类行按 uncategorizedLabel 显示 */
export function CategorySidebar({
  title,
  activeId,
  onSelect,
  uncategorizedLabel,
  categories,
}: CategorySidebarProps & { readonly categories: readonly CategoryCount[] }) {
  const { t } = useLocale();
  return (
    <aside className={SIDEBAR_CLASS} aria-label={title}>
      <h2 className={TITLE_CLASS}>{title}</h2>
      <ul className="space-y-0.5">
        <li>
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-pressed={activeId === null}
            className={`${ITEM_CLASS} ${activeId === null ? ACTIVE_CLASS : 'text-[#e6e1d3]'}`}
          >
            <span className="flex-1">{t('dicts.categories.all')}</span>
            <span className={COUNT_CLASS}>
              {categories.reduce((sum, category) => sum + category.count, 0).toLocaleString()}
            </span>
          </button>
        </li>
        {categories.map((category) => (
          <CategoryRow
            key={category.id}
            id={category.id}
            nameZh={category.nameZh || uncategorizedLabel || t('dicts.categories.uncategorized')}
            nameEn={category.nameZh ? category.nameEn : ''}
            count={category.count}
            activeId={activeId}
            onSelect={onSelect}
          />
        ))}
      </ul>
    </aside>
  );
}

/** 成就分类树：根分类（parentId=null）下缩进列出直属子分类，count 为服务端沿树累加后的可见成就数 */
export function AchievementCategorySidebar({
  title,
  categories,
  activeId,
  onSelect,
}: CategorySidebarProps & { readonly categories: readonly AchievementCategory[] }) {
  const { t } = useLocale();
  const roots = categories.filter((category) => category.parentId === null);
  const childrenOf = (rootId: number) => categories.filter((c) => c.parentId === rootId);

  return (
    <aside className={SIDEBAR_CLASS} aria-label={title}>
      <h2 className={TITLE_CLASS}>{title}</h2>
      <ul className="space-y-0.5">
        <li>
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-pressed={activeId === null}
            className={`${ITEM_CLASS} ${activeId === null ? ACTIVE_CLASS : 'text-[#e6e1d3]'}`}
          >
            <span className="flex-1">{t('dicts.categories.all')}</span>
          </button>
        </li>
        {roots.map((root) => (
          <li key={root.id}>
            <ul>
              <CategoryRow
                id={root.id}
                nameZh={root.nameZh}
                nameEn={root.nameEn}
                count={root.count}
                activeId={activeId}
                onSelect={onSelect}
              />
              {childrenOf(root.id).map((child) => (
                <CategoryRow
                  key={child.id}
                  id={child.id}
                  nameZh={child.nameZh}
                  nameEn={child.nameEn}
                  count={child.count}
                  activeId={activeId}
                  onSelect={onSelect}
                  indent
                />
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** 分类名（当前语言）→ 回到对应列表页并带上分类筛选；详情 / 列表页共用 */
export function CategoryRef({
  listPath,
  categoryId,
  nameZh,
  nameEn,
}: {
  readonly listPath: string;
  readonly categoryId: number | null;
  readonly nameZh: string;
  readonly nameEn: string;
}) {
  const name = useEntityName(nameZh, nameEn);
  if (categoryId === null) return <span className="text-[#e6e1d3]">{name.primary || '—'}</span>;
  return (
    <Link to={`${listPath}?category=${categoryId}`} className="text-[#ffd100] hover:underline">
      {name.primary}
    </Link>
  );
}
