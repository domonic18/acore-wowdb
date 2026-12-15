import { useState } from 'react';

import { LOCALES } from '@acore-wowdb/shared';

import { LOCALE_AUTONYMS, useLocale } from '../lib/i18n';

const ITEM_CLASS =
  'block w-full cursor-pointer whitespace-nowrap px-3 py-1.5 text-left text-sm hover:bg-[#1e232b] hover:text-[#ffd100]';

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
        className="cursor-pointer rounded px-1.5 py-0.5 text-xs whitespace-nowrap text-[#a39f93] hover:text-[#ffd100]"
      >
        {LOCALE_AUTONYMS[locale]} ▾
      </button>
      {/* 窄屏下按钮随 flex 换行到行首，右对齐会把菜单裁出视口；sm 起按钮在行尾才用右对齐 */}
      {open && (
        <div
          role="menu"
          aria-label={t('locale.menuLabel')}
          className="absolute top-full left-0 z-30 min-w-28 rounded border border-[#2a2d33] bg-[#12151a] py-1 shadow-xl shadow-black/50 sm:left-auto sm:right-0"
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
              className={`${ITEM_CLASS} ${item === locale ? 'text-[#ffd100]' : 'text-[#e6e1d3]'}`}
            >
              {LOCALE_AUTONYMS[item]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
