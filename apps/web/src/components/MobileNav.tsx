import { ChevronDown, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';

import { cn } from '../lib/cn';
import { pickText, useLocale } from '../lib/i18n';
import { getNavEntries } from '../lib/site';
import { IconButton } from './ui/Button';

/** 窄屏导航抽屉：汉堡按钮 + 右侧抽屉（一级入口 + 可展开子菜单），Esc / 遮罩 / 路由变化自动关闭 */
export function MobileNav() {
  const { locale, t } = useLocale();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const entries = getNavEntries(locale);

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
                <IconButton
                  aria-label={t('nav.closeMenu')}
                  size="md"
                  onClick={() => setOpen(false)}
                >
                  <X size={18} aria-hidden="true" />
                </IconButton>
              </div>
              <nav className="flex-1 overflow-y-auto p-2">
                <ul className="space-y-0.5">
                  {entries.map((entry) => {
                    const label = pickText(entry.label, locale);
                    const hasChildren = entry.children !== undefined && entry.children.length > 0;
                    const isExpanded = expanded === entry.key;
                    return (
                      <li key={entry.key}>
                        <div className="flex items-center gap-1">
                          {entry.to !== undefined ? (
                            <Link
                              to={entry.to}
                              onClick={() => setOpen(false)}
                              className="min-w-0 flex-1 rounded-md px-3 py-2 text-sm text-ink transition-colors duration-150 hover:bg-panel-hover hover:text-gold"
                            >
                              {label}
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setExpanded(isExpanded ? null : entry.key)}
                              className="min-w-0 flex-1 cursor-pointer rounded-md px-3 py-2 text-left text-sm text-ink transition-colors duration-150 hover:bg-panel-hover hover:text-gold"
                            >
                              {label}
                            </button>
                          )}
                          {hasChildren && (
                            <button
                              type="button"
                              aria-label={t('nav.submenuLabel', { label })}
                              aria-expanded={isExpanded}
                              onClick={() => setExpanded(isExpanded ? null : entry.key)}
                              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-soft transition-colors duration-150 hover:bg-panel-hover hover:text-gold"
                            >
                              <ChevronDown
                                size={15}
                                aria-hidden="true"
                                className={cn(
                                  'transition-transform duration-150',
                                  isExpanded && 'rotate-180',
                                )}
                              />
                            </button>
                          )}
                        </div>
                        {hasChildren && isExpanded && (
                          <ul className="mb-1 ml-3 space-y-0.5 border-l border-edge-subtle pl-2 animate-fade-in">
                            {entry.to !== undefined && (
                              <li>
                                <Link
                                  to={entry.to}
                                  onClick={() => setOpen(false)}
                                  className="block rounded-md px-3 py-1.5 text-xs font-medium text-gold hover:bg-panel-hover"
                                >
                                  {t('nav.allOf', { label })}
                                </Link>
                              </li>
                            )}
                            {entry.children?.map((child) => (
                              <li key={child.to}>
                                <Link
                                  to={child.to}
                                  onClick={() => setOpen(false)}
                                  className="block rounded-md px-3 py-1.5 text-xs text-ink-soft transition-colors duration-150 hover:bg-panel-hover hover:text-ink"
                                >
                                  {child.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
