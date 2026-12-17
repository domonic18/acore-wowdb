import { useState } from 'react';
import { Link, NavLink } from 'react-router';

import { cn } from '../lib/cn';
import { pickText, useLocale } from '../lib/i18n';
import type { NavEntry } from '../lib/site';

export const NAV_LINK_CLASS = ({ isActive }: { isActive: boolean }) =>
  cn(
    'relative shrink-0 whitespace-nowrap py-1 text-sm transition-colors duration-150',
    'after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-center after:rounded-full after:bg-gold after:transition-transform after:duration-200',
    isActive
      ? 'font-medium text-gold after:scale-x-100'
      : 'text-ink-soft after:scale-x-0 hover:text-ink hover:after:scale-x-100',
  );

const MENU_ITEM_CLASS =
  'block whitespace-nowrap px-3 py-1.5 text-sm text-ink transition-colors duration-150 hover:bg-panel-hover hover:text-gold';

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
          className="shrink-0 cursor-not-allowed text-sm text-ink-muted"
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
          className={cn(
            'flex cursor-pointer items-center gap-0.5 whitespace-nowrap py-1 text-sm transition-colors duration-150',
            open ? 'font-medium text-gold' : 'text-ink-soft hover:text-ink',
          )}
        >
          {label}
          <span
            aria-hidden="true"
            className={cn(
              'text-[10px] text-ink-muted transition-transform duration-150',
              open && 'rotate-180 text-gold',
            )}
          >
            ▾
          </span>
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
            className={cn(
              'ml-0.5 cursor-pointer rounded px-1 py-0.5 text-[10px] transition-colors duration-150',
              open ? 'text-gold' : 'text-ink-muted hover:text-gold',
            )}
          >
            ▾
          </button>
        </>
      )}
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={cn(
            'absolute top-full z-30 min-w-40 rounded-lg border border-edge bg-panel-raised py-1.5 shadow-pop animate-fade-in',
            entry.align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {entry.to !== undefined && (
            <Link
              role="menuitem"
              to={entry.to}
              onClick={closeOnNavigate}
              className={cn(MENU_ITEM_CLASS, 'font-medium text-gold')}
            >
              {t('nav.allOf', { label })}
            </Link>
          )}
          <div aria-hidden="true" className="my-1 h-px bg-edge-subtle" />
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
