import { useState } from 'react';
import { Link, NavLink } from 'react-router';

import { cn } from '../lib/cn';
import { pickText, useLocale } from '../lib/i18n';
import type { NavEntry, NavNode } from '../lib/site-nav';
import { ItemIcon } from './ItemIcon';

/** 一级项文字盒统一 `px-1`，▾ 按钮与无子菜单项的占位同宽，保证任意相邻两项的文字间距一致 */
export const NAV_LINK_CLASS = ({ isActive }: { isActive: boolean }) =>
  cn(
    'relative shrink-0 whitespace-nowrap px-1 py-1 text-sm transition-colors duration-150',
    'after:absolute after:inset-x-1 after:-bottom-0.5 after:h-0.5 after:origin-center after:rounded-full after:bg-gold after:transition-transform after:duration-200',
    isActive
      ? 'font-medium text-gold after:scale-x-100'
      : 'text-ink-soft after:scale-x-0 hover:text-ink hover:after:scale-x-100',
  );

const CARET_ZONE_CLASS = 'flex w-3.5 shrink-0 items-center justify-center text-[10px]';

const MENU_ITEM_CLASS =
  'flex items-center gap-2 whitespace-nowrap rounded px-3 py-1.5 text-sm text-ink transition-colors duration-150 hover:bg-panel-hover hover:text-gold';

const HEADING_CLASS =
  'mb-1 flex items-center gap-2 rounded px-3 py-1 text-xs font-semibold tracking-wide uppercase transition-colors duration-150';

/** 叶子：有 to 且没有 children */
type NavLeafNode = NavNode & { readonly to: string };

const isLeaf = (node: NavNode): node is NavLeafNode =>
  node.to !== undefined && (node.children?.length ?? 0) === 0;

/** 复合分组：children 里还有分组（如 护甲 → 布甲 → 槽位），面板里独占一块 */
const isCompound = (node: NavNode): boolean =>
  (node.children ?? []).some((child) => (child.children?.length ?? 0) > 0);

interface NavPanelProps {
  readonly onNavigate: () => void;
}

function NavLeaf({ node, onNavigate }: NavPanelProps & { readonly node: NavLeafNode }) {
  const { locale } = useLocale();
  const label = pickText(node.label, locale);
  return (
    <Link role="menuitem" to={node.to} onClick={onNavigate} className={MENU_ITEM_CLASS}>
      {node.icon !== undefined && <ItemIcon icon={node.icon} name={label} size="sm" decorative />}
      {label}
    </Link>
  );
}

function NavHeading({ node, onNavigate }: NavPanelProps & { readonly node: NavNode }) {
  const { locale } = useLocale();
  const label = pickText(node.label, locale);
  const icon = node.icon !== undefined && (
    <ItemIcon icon={node.icon} name={label} size="sm" decorative />
  );
  if (node.to === undefined) {
    return (
      <div role="presentation" className={cn(HEADING_CLASS, 'text-ink-muted')}>
        {icon}
        {label}
      </div>
    );
  }
  return (
    <Link
      role="menuitem"
      to={node.to}
      onClick={onNavigate}
      className={cn(HEADING_CLASS, 'text-gold hover:bg-panel-hover hover:text-gold-bright')}
    >
      {icon}
      {label}
    </Link>
  );
}

/** 面板中的一列：分组标题（可点链接或纯标题）+ 叶子列表；叶子多时两列排布 */
function NavColumn({ node, onNavigate }: NavPanelProps & { readonly node: NavNode }) {
  const { locale } = useLocale();
  const children = node.children ?? [];
  if (isLeaf(node)) {
    return (
      <div role="none" className="min-w-28">
        <NavLeaf node={node} onNavigate={onNavigate} />
      </div>
    );
  }
  const label = pickText(node.label, locale);
  return (
    <div role="group" aria-label={label} className="min-w-28">
      <NavHeading node={node} onNavigate={onNavigate} />
      <div
        role="none"
        className={cn('grid gap-x-3 gap-y-0.5', children.length > 14 && 'grid-cols-2')}
      >
        {children.map((child) =>
          isLeaf(child) ? <NavLeaf key={child.key} node={child} onNavigate={onNavigate} /> : null,
        )}
      </div>
    </div>
  );
}

const PANEL_ROW_CLASS = 'flex flex-wrap items-start gap-x-6 gap-y-3';

/**
 * 面板内容按节点形态分块：连续的简单节点（叶子 / 单层分组）排成一行多列，
 * 复合分组各自独占一块（标题 + 内部分组横排）。
 */
function NavPanelContent({
  nodes,
  onNavigate,
}: NavPanelProps & { readonly nodes: readonly NavNode[] }) {
  const blocks: NavNode[][] = [];
  for (const node of nodes) {
    const last = blocks.at(-1);
    const lastIsRow = last !== undefined && last[0] !== undefined && !isCompound(last[0]);
    if (isCompound(node) || !lastIsRow) blocks.push([node]);
    else last?.push(node);
  }
  return (
    <div role="none" className="space-y-3">
      {blocks.map((block) => {
        const first = block[0];
        if (first === undefined) return null;
        if (!isCompound(first)) {
          return (
            <div key={first.key} role="none" className={PANEL_ROW_CLASS}>
              {block.map((node) => (
                <NavColumn key={node.key} node={node} onNavigate={onNavigate} />
              ))}
            </div>
          );
        }
        return (
          <section
            key={first.key}
            role="none"
            className="space-y-2 border-t border-edge-subtle pt-3 first:border-t-0 first:pt-0"
          >
            <NavHeading node={first} onNavigate={onNavigate} />
            <div role="none" className={PANEL_ROW_CLASS}>
              {(first.children ?? []).map((child) => (
                <NavColumn key={child.key} node={child} onNavigate={onNavigate} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

interface NavMenuProps {
  readonly entry: NavEntry;
}

/**
 * 顶栏一级菜单：一级文字始终是链接（点击即跳转），旁边的 ▾ 按钮与悬停负责展开子菜单，
 * 这样触屏（无悬停）与键盘用户都有确定的展开途径。
 * 带 children 而没有 to 的「更多」类菜单：标签本身就是展开按钮，没有「全部 X」项。
 * 悬停与点击分开记状态（open = hovered || pinned）：若点击只做 toggle，鼠标用户悬停展开后再点 ▾ 反而会收起。
 * 点击任意菜单项 / 一级链接后进入 dismissed：鼠标仍停在菜单上也不重新展开，移出再进入才恢复。
 * 下拉是横跨顶栏的多列面板：header 的 backdrop-blur 是 fixed 后代的包含块，面板因此贴顶栏底边铺满；
 * 透明过渡条把一级项与面板之间的 nav 内边距纳入悬停区域，鼠标下移不会误收起。
 */
export function NavMenu({ entry }: NavMenuProps) {
  const { locale, t } = useLocale();
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const label = pickText(entry.label, locale);
  const hasChildren = entry.children !== undefined && entry.children.length > 0;
  const open = !dismissed && (hovered || pinned);

  if (!hasChildren) {
    if (entry.to === undefined) {
      return (
        <div className="flex shrink-0 items-center">
          <span
            aria-disabled="true"
            title={t('common.comingSoon')}
            className="shrink-0 cursor-not-allowed px-1 py-1 text-sm text-ink-muted"
          >
            {label}
          </span>
          <span aria-hidden="true" className={CARET_ZONE_CLASS} />
        </div>
      );
    }
    return (
      <div className="flex shrink-0 items-center">
        <NavLink to={entry.to} className={NAV_LINK_CLASS}>
          {label}
        </NavLink>
        <span aria-hidden="true" className={CARET_ZONE_CLASS} />
      </div>
    );
  }

  const closeOnNavigate = () => {
    setPinned(false);
    setDismissed(true);
  };

  return (
    <div
      className="relative flex shrink-0 items-center"
      onMouseEnter={() => {
        setHovered(true);
        setDismissed(false);
      }}
      onMouseLeave={() => {
        setHovered(false);
        setDismissed(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPinned(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') closeOnNavigate();
      }}
    >
      {entry.to === undefined ? (
        <button
          type="button"
          aria-label={t('nav.submenuLabel', { label })}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => {
            setPinned((value) => !value);
            setDismissed(false);
          }}
          className={cn(
            'flex shrink-0 cursor-pointer items-center whitespace-nowrap py-1 text-sm transition-colors duration-150',
            open ? 'font-medium text-gold' : 'text-ink-soft hover:text-ink',
          )}
        >
          <span className="px-1">{label}</span>
          <span
            aria-hidden="true"
            className={cn(
              CARET_ZONE_CLASS,
              'transition-transform duration-150',
              open ? 'rotate-180 text-gold' : 'text-ink-muted',
            )}
          >
            ▾
          </span>
        </button>
      ) : (
        <>
          <NavLink to={entry.to} className={NAV_LINK_CLASS} onClick={closeOnNavigate}>
            {label}
          </NavLink>
          <button
            type="button"
            aria-label={t('nav.submenuLabel', { label })}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => {
              setPinned((value) => !value);
              setDismissed(false);
            }}
            className={cn(
              CARET_ZONE_CLASS,
              'cursor-pointer py-1 transition-colors duration-150',
              open ? 'text-gold' : 'text-ink-muted hover:text-gold',
            )}
          >
            ▾
          </button>
        </>
      )}
      {/* nav 的 py-2.5 在一级项与面板之间留出空隙，用透明过渡条补上悬停区域 */}
      {open && <div aria-hidden="true" className="absolute inset-x-0 -bottom-3 z-30 h-3" />}
      {open && (
        <div
          role="menu"
          aria-label={label}
          className="fixed inset-x-0 top-full z-30 animate-fade-in"
        >
          <div className="border-b border-edge bg-panel-raised shadow-pop">
            <div className="mx-auto max-h-[min(70vh,640px)] max-w-7xl overflow-y-auto px-4 py-3 sm:px-6">
              {entry.to !== undefined && (
                <>
                  <Link
                    role="menuitem"
                    to={entry.to}
                    onClick={closeOnNavigate}
                    className={cn(MENU_ITEM_CLASS, 'font-medium text-gold')}
                  >
                    {t('nav.allOf', { label })}
                  </Link>
                  <div aria-hidden="true" className="my-1 h-px bg-edge-subtle" />
                </>
              )}
              <NavPanelContent nodes={entry.children ?? []} onNavigate={closeOnNavigate} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
