import { useState } from 'react';
import { Link, NavLink } from 'react-router';

import { pickText, useLocale } from '../lib/i18n';
import type { NavEntry } from '../lib/site';

export const NAV_LINK_CLASS = ({ isActive }: { isActive: boolean }) =>
  `shrink-0 whitespace-nowrap text-sm ${isActive ? 'font-medium text-[#ffd100]' : 'hover:text-[#ffd100]'}`;

const MENU_ITEM_CLASS =
  'block whitespace-nowrap px-3 py-1.5 text-sm text-[#e6e1d3] hover:bg-[#1e232b] hover:text-[#ffd100]';

interface NavMenuProps {
  readonly entry: NavEntry;
}

/**
 * 顶栏一级菜单：一级文字始终是链接（点击即跳转），旁边的 ▾ 按钮与悬停负责展开子菜单，
 * 这样触屏（无悬停）与键盘用户都有确定的展开途径。
 * 带 children 而没有 to 的「更多」类菜单：标签本身就是展开按钮，没有「全部 X」项。
 * 悬停与点击分开记状态（open = hovered || pinned）：若点击只做 toggle，鼠标用户悬停展开后再点 ▾ 反而会收起。
 */
export function NavMenu({ entry }: NavMenuProps) {
  const { locale, t } = useLocale();
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const label = pickText(entry.label, locale);
  const hasChildren = entry.children !== undefined && entry.children.length > 0;
  const open = hovered || pinned;

  if (!hasChildren) {
    if (entry.to === undefined) {
      return (
        <span
          aria-disabled="true"
          title={t('common.comingSoon')}
          className="shrink-0 cursor-not-allowed text-sm text-[#7d7a70]"
        >
          {label}
        </span>
      );
    }
    return (
      <NavLink to={entry.to} className={NAV_LINK_CLASS}>
        {label}
      </NavLink>
    );
  }

  const closeOnNavigate = () => {
    setPinned(false);
  };

  return (
    <div
      className="relative flex shrink-0 items-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPinned(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setPinned(false);
      }}
    >
      {entry.to === undefined ? (
        <button
          type="button"
          aria-label={t('nav.submenuLabel', { label })}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setPinned((value) => !value)}
          className={`cursor-pointer whitespace-nowrap text-sm ${
            open ? 'font-medium text-[#ffd100]' : 'hover:text-[#ffd100]'
          }`}
        >
          {label}
          <span className="ml-0.5 text-xs text-[#a39f93]">▾</span>
        </button>
      ) : (
        <>
          <NavLink to={entry.to} className={NAV_LINK_CLASS}>
            {label}
          </NavLink>
          <button
            type="button"
            aria-label={t('nav.submenuLabel', { label })}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setPinned((value) => !value)}
            className={`ml-0.5 cursor-pointer rounded px-1 text-xs ${
              open ? 'text-[#ffd100]' : 'text-[#a39f93] hover:text-[#ffd100]'
            }`}
          >
            ▾
          </button>
        </>
      )}
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={`absolute top-full z-30 min-w-36 rounded border border-[#2a2d33] bg-[#12151a] py-1 shadow-xl shadow-black/50 ${
            entry.align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {entry.to !== undefined && (
            <Link
              role="menuitem"
              to={entry.to}
              onClick={closeOnNavigate}
              className={`${MENU_ITEM_CLASS} font-medium text-[#ffd100]`}
            >
              {t('nav.allOf', { label })}
            </Link>
          )}
          {entry.children?.map((child) => (
            <Link
              key={child.to}
              role="menuitem"
              to={child.to}
              onClick={closeOnNavigate}
              className={MENU_ITEM_CLASS}
            >
              {child.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
