import { Check, ChevronDown, Globe } from 'lucide-react';
import { useState } from 'react';

import { LOCALES } from '@acore-wowdb/shared';

import { cn } from '../lib/cn';
import { LOCALE_AUTONYMS, useLocale } from '../lib/i18n';

const ITEM_CLASS =
  'flex w-full cursor-pointer items-center justify-between gap-3 whitespace-nowrap px-3 py-1.5 text-left text-sm transition-colors duration-150 hover:bg-panel-hover hover:text-gold';

/** 顶栏语言菜单：显示各语言本名（中文 / English），当前语言打勾；Esc / 焦点移出 / 选中后收起 */
export function LocaleMenu() {
  const { locale, setLocale, t } = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative shrink-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={t('locale.menuLabel')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-xs whitespace-nowrap transition-colors duration-150',
          open ? 'bg-panel-hover text-gold' : 'text-ink-soft hover:bg-panel-hover hover:text-gold',
        )}
      >
        <Globe size={13} aria-hidden="true" />
        {LOCALE_AUTONYMS[locale]}
        <ChevronDown
          size={12}
          aria-hidden="true"
          className={cn('transition-transform duration-150', open && 'rotate-180')}
        />
      </button>
      {/* 窄屏下按钮随 flex 换行到行首，右对齐会把菜单裁出视口；sm 起按钮在行尾才用右对齐 */}
      {open && (
        <div
          role="menu"
          aria-label={t('locale.menuLabel')}
          className="absolute top-full left-0 z-30 mt-1 min-w-32 rounded-lg border border-edge bg-panel-raised py-1 shadow-pop animate-fade-in sm:left-auto sm:right-0"
        >
          {LOCALES.map((item) => (
            <button
              key={item}
              type="button"
              role="menuitemradio"
              aria-checked={item === locale}
              onClick={() => {
                setLocale(item);
                setOpen(false);
              }}
              className={cn(ITEM_CLASS, item === locale ? 'text-gold' : 'text-ink')}
            >
              {LOCALE_AUTONYMS[item]}
              {item === locale && <Check size={13} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
