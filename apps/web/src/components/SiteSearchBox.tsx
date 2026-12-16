import type { EntityType, SearchHit } from '@acore-wowdb/shared';
import { type FormEvent, type KeyboardEvent, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { useSuggest } from '../features/search/hooks';
import { ENTITY_TYPE_LABEL_KEYS, useEntityName, useLocale } from '../lib/i18n';
import { qualityColor } from '../lib/quality';
import { dictDetailPathOf } from './DictLink';
import { ItemIcon } from './ItemIcon';

const SIZE_CLASSES = {
  sm: 'w-full rounded border border-[#2a2d33] bg-[#0b0d10] px-3 py-1.5 text-sm outline-none focus:border-[#ffd100] sm:w-56',
  lg: 'min-w-0 flex-1 rounded-lg border border-[#2a2d33] bg-[#12151a] px-4 py-3 text-base outline-none focus:border-[#ffd100]',
} as const;

/** 已上线详情页的实体直达；其余类型回落到以名称为关键词的搜索页 */
const LIVE_DETAIL_PATHS: Readonly<Partial<Record<EntityType, string>>> = {
  item: '/item',
  npc: '/npc',
  object: '/object',
  zone: '/zone',
  quest: '/quest',
  // 坐骑检索行的 entity_id 就是坐骑法术 ID，直达法术页
  spell: '/spell',
  mount: '/spell',
};

export function searchHitPath(hit: SearchHit): string {
  const prefix = LIVE_DETAIL_PATHS[hit.entityType] ?? dictDetailPathOf(hit.entityType);
  if (prefix !== undefined) return `${prefix}/${hit.entityId}`;
  return `/search?${new URLSearchParams({ q: hit.nameZh })}`;
}

const OPTION_CLASS =
  'flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-[#1e232b] aria-selected:bg-[#1e232b]';

function SuggestionOption({
  id,
  hit,
  active,
  onSelect,
}: {
  readonly id: string;
  readonly hit: SearchHit;
  readonly active: boolean;
  readonly onSelect: () => void;
}) {
  const { t } = useLocale();
  const name = useEntityName(hit.nameZh, hit.nameEn);
  return (
    <li id={id} role="option" aria-selected={active} onClick={onSelect} className={OPTION_CLASS}>
      <ItemIcon icon={hit.icon} name={name.primary} quality={hit.quality} size="sm" />
      <span className="min-w-0 flex-1 truncate">
        <span style={{ color: qualityColor(hit.quality) }}>{name.primary}</span>
        {name.secondary !== '' && (
          <span className="ml-1.5 text-xs text-[#7d7a70]">{name.secondary}</span>
        )}
      </span>
      <span className="shrink-0 text-xs text-[#7d7a70]">
        {t(ENTITY_TYPE_LABEL_KEYS[hit.entityType])}
      </span>
    </li>
  );
}

/**
 * 顶栏 / 首页共用的搜索入口：输入时 200ms 防抖联想（↑↓ 选择、Enter 直达实体、Esc 收起），
 * 未选中联想项时提交跳转 /search?q=…，结果查询由搜索页自己发起。
 */
export function SiteSearchBox({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  const { t } = useLocale();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const keyword = params.get('q') ?? '';
  // 输入框显示用户草稿，未编辑时跟随 URL 的 q；提交后草稿清空回到跟随状态
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const value = draft ?? keyword;
  const { data: suggestions } = useSuggest(value);
  const list = suggestions ?? [];
  const showList = open && value.trim() !== '' && list.length > 0;
  const listboxId = size === 'lg' ? 'site-search-suggest-lg' : 'site-search-suggest-sm';

  function go(path: string) {
    setDraft(null);
    setOpen(false);
    setActiveIndex(-1);
    navigate(path);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (showList && activeIndex >= 0 && list[activeIndex] !== undefined) {
      go(searchHitPath(list[activeIndex]));
      return;
    }
    const trimmed = value.trim();
    go(trimmed ? `/search?${new URLSearchParams({ q: trimmed })}` : '/search');
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (list.length === 0) return;
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) =>
        event.key === 'ArrowDown'
          ? current >= list.length - 1
            ? 0
            : current + 1
          : current <= 0
            ? list.length - 1
            : current - 1,
      );
    }
  }

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={`relative ${size === 'lg' ? 'flex gap-2' : undefined}`}
    >
      <div className={size === 'lg' ? 'relative min-w-0 flex-1' : 'relative'}>
        <input
          type="search"
          aria-label={t('search.boxLabel')}
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listboxId}
          aria-activedescendant={
            showList && activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined
          }
          placeholder={t('search.placeholder')}
          value={value}
          onChange={(event) => {
            setDraft(event.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            setOpen(false);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          className={SIZE_CLASSES[size]}
        />
        {showList && (
          <ul
            id={listboxId}
            role="listbox"
            aria-label={t('search.suggestLabel')}
            // 阻止 mousedown 抢走输入框焦点，否则 onBlur 先收起列表导致点击失效
            onMouseDown={(event) => event.preventDefault()}
            className="absolute top-full left-0 z-40 mt-1 max-h-80 w-full min-w-56 overflow-y-auto rounded border border-[#2a2d33] bg-[#12151a] py-1 shadow-xl shadow-black/50"
          >
            {list.map((hit, index) => (
              <SuggestionOption
                key={`${hit.entityType}:${hit.entityId}`}
                id={`${listboxId}-${index}`}
                hit={hit}
                active={index === activeIndex}
                onSelect={() => go(searchHitPath(hit))}
              />
            ))}
          </ul>
        )}
      </div>
      {size === 'lg' && (
        <button
          type="submit"
          className="shrink-0 cursor-pointer rounded-lg border border-[#ffd100]/60 bg-[#1a1812] px-5 text-sm font-medium whitespace-nowrap text-[#ffd100] hover:bg-[#262218]"
        >
          {t('search.submit')}
        </button>
      )}
    </form>
  );
}
