import { ChevronDown, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';

import { cn } from '../lib/cn';
import { pickText, useLocale } from '../lib/i18n';
import { getNavEntries, type NavNode } from '../lib/site-nav';
import { ItemIcon } from './ItemIcon';
import { IconButton } from './ui/Button';

const MOBILE_LINK_CLASS =
  'flex min-w-0 flex-1 items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-ink transition-colors duration-150 hover:bg-panel-hover hover:text-gold';

const MOBILE_TOGGLE_CLASS =
  'flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-soft transition-colors duration-150 hover:bg-panel-hover hover:text-gold';

const CHEVRON_CLASS = 'transition-transform duration-150';

interface MobileNavNodeProps {
  readonly node: NavNode;
  /** 从一级 key 起的展开路径，同级内唯一 */
  readonly path: string;
  readonly expanded: ReadonlySet<string>;
  readonly onToggle: (path: string) => void;
  readonly onNavigate: () => void;
}

/** 抽屉内任意深度节点：有 to 时文字是链接 + 旁边的 ▾ 展开按钮，纯分组标题本身就是展开按钮 */
function MobileNavNode({ node, path, expanded, onToggle, onNavigate }: MobileNavNodeProps) {
  const { locale, t } = useLocale();
  const label = pickText(node.label, locale);
  const children = node.children ?? [];
  const isExpanded = expanded.has(path);
  const icon = node.icon !== undefined && (
    <ItemIcon icon={node.icon} name={label} size="sm" decorative />
  );

  if (children.length === 0) {
    if (node.to === undefined) return null;
    return (
      <li>
        <Link
          to={node.to}
          onClick={onNavigate}
          className={cn(MOBILE_LINK_CLASS, 'py-1.5 text-xs text-ink-soft')}
        >
          {icon}
          <span className="truncate">{label}</span>
        </Link>
      </li>
    );
  }

  return (
    <li>
      <div className="flex items-center gap-1">
        {node.to !== undefined ? (
          <>
            <Link to={node.to} onClick={onNavigate} className={MOBILE_LINK_CLASS}>
              {icon}
              <span className="truncate">{label}</span>
            </Link>
            <button
              type="button"
              aria-label={t('nav.submenuLabel', { label })}
              aria-expanded={isExpanded}
              onClick={() => onToggle(path)}
              className={MOBILE_TOGGLE_CLASS}
            >
              <ChevronDown
                size={15}
                aria-hidden="true"
                className={cn(CHEVRON_CLASS, isExpanded && 'rotate-180')}
              />
            </button>
          </>
        ) : (
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => onToggle(path)}
            className={cn(
              MOBILE_LINK_CLASS,
              'cursor-pointer',
              isExpanded && 'bg-panel-hover text-gold',
            )}
          >
            {icon}
            <span className="truncate">{label}</span>
            <ChevronDown
              size={15}
              aria-hidden="true"
              className={cn(CHEVRON_CLASS, 'ml-auto', isExpanded && 'rotate-180')}
            />
          </button>
        )}
      </div>
      {isExpanded && (
        <ul className="mb-1 ml-3 space-y-0.5 border-l border-edge-subtle pl-2 animate-fade-in">
          {node.to !== undefined && (
            <li>
              <Link
                to={node.to}
                onClick={onNavigate}
                className="block rounded-md px-3 py-1.5 text-xs font-medium text-gold hover:bg-panel-hover"
              >
                {t('nav.allOf', { label })}
              </Link>
            </li>
          )}
          {children.map((child) => (
            <MobileNavNode
              key={child.key}
              node={child}
              path={`${path}/${child.key}`}
              expanded={expanded}
              onToggle={onToggle}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/** 窄屏导航抽屉：汉堡按钮 + 右侧抽屉（一级入口 + 任意深度手风琴子菜单），Esc / 遮罩 / 路由变化自动关闭 */
export function MobileNav() {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const panelRef = useRef<HTMLDivElement>(null);
  const entries = getNavEntries();

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const togglePath = (path: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };
  const close = () => setOpen(false);

  return (
    <>
      <IconButton
        aria-label={open ? t('nav.closeMenu') : t('nav.openMenu')}
        aria-expanded={open}
        aria-controls="mobile-nav-drawer"
        size="md"
        className="lg:hidden"
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
      </IconButton>

      {/* header 的 backdrop-blur 会成为 fixed 后代的包含块，抽屉必须 portal 到 body 才能铺满视口 */}
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm lg:hidden animate-fade-in"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <div
              ref={panelRef}
              id="mobile-nav-drawer"
              role="dialog"
              aria-modal="true"
              aria-label={t('nav.mobileMenu')}
              tabIndex={-1}
              className="absolute right-0 top-0 flex h-full w-80 max-w-[86vw] flex-col border-l border-edge bg-panel shadow-pop outline-none animate-fade-in"
            >
              <div className="flex items-center justify-between border-b border-edge px-4 py-3">
                <span className="font-display text-sm font-bold text-gold">
                  {t('nav.mobileMenu')}
                </span>
                <IconButton aria-label={t('nav.closeMenu')} size="md" onClick={close}>
                  <X size={18} aria-hidden="true" />
                </IconButton>
              </div>
              <nav className="flex-1 overflow-y-auto p-2">
                <ul className="space-y-0.5">
                  {entries.map((entry) => (
                    <MobileNavNode
                      key={entry.key}
                      node={entry}
                      path={entry.key}
                      expanded={expanded}
                      onToggle={togglePath}
                      onNavigate={close}
                    />
                  ))}
                </ul>
              </nav>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
