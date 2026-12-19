import type { EntityType, Locale, LocaleText } from '@acore-wowdb/shared';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

import { enUS } from './messages.en-US';
import { zhCN, type MessageKey } from './messages.zh-CN';

export type { LocaleText, MessageKey };

export type MessageParams = Readonly<Record<string, string | number>>;

/** 复数文案基准键：`xxx.one` / `xxx.other` 成对出现，`tn()` 按数量选取 */
type PluralBase<Key> = Key extends `${infer base}.one` ? base : never;
export type PluralKey = PluralBase<MessageKey>;

const DICTIONARIES: Readonly<Record<Locale, Readonly<Record<MessageKey, string>>>> = {
  'zh-CN': zhCN,
  'en-US': enUS,
};

export const LOCALE_STORAGE_KEY = 'wowdb:locale';
export const DEFAULT_LOCALE: Locale = 'zh-CN';

/** 语言菜单显示各自的本名，切换前就能看懂 */
export const LOCALE_AUTONYMS: Readonly<Record<Locale, string>> = {
  'zh-CN': '中文',
  'en-US': 'English',
};

/** 行内并列词的分隔符（职能标签等） */
export const LIST_SEPARATOR: Readonly<Record<Locale, string>> = {
  'zh-CN': '、',
  'en-US': ', ',
};

export const ENTITY_TYPE_LABEL_KEYS: Readonly<Record<EntityType, MessageKey>> = {
  item: 'entityType.item',
  npc: 'entityType.npc',
  quest: 'entityType.quest',
  spell: 'entityType.spell',
  object: 'entityType.object',
  achievement: 'entityType.achievement',
  zone: 'entityType.zone',
  faction: 'entityType.faction',
  item_set: 'entityType.item_set',
  mount: 'entityType.mount',
  title: 'entityType.title',
  currency: 'entityType.currency',
  event: 'entityType.event',
  skill: 'entityType.skill',
};

/** AoWoW 遗留口径：`?locale=4` 为简体中文、`?locale=0` 为英文；其余值忽略 */
export function parseLocaleParam(raw: string | null): Locale | null {
  if (raw === '4') return 'zh-CN';
  if (raw === '0') return 'en-US';
  return null;
}

export function readStoredLocale(): Locale | null {
  try {
    const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return raw === 'zh-CN' || raw === 'en-US' ? raw : null;
  } catch {
    // 隐私模式 / 禁用存储时访问 localStorage 会抛，视为未持久化
    return null;
  }
}

function writeStoredLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // 存储不可用时仅本次会话生效
  }
}

export function interpolate(template: string, params?: MessageParams): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

export function pickText(text: LocaleText, locale: Locale): string {
  return text[locale];
}

export function translate(locale: Locale, key: MessageKey, params?: MessageParams): string {
  return interpolate(DICTIONARIES[locale][key], params);
}

/** 中英复数规则一致：1 取 `.one`，其余取 `.other`（中文两键文案相同）；数量带千分位 */
export function translatePlural(
  locale: Locale,
  key: PluralKey,
  count: number,
  params?: MessageParams,
): string {
  const pluralKey: MessageKey = `${key}.${count === 1 ? 'one' : 'other'}`;
  return translate(locale, pluralKey, { ...params, count: count.toLocaleString(locale) });
}

export interface LocaleContextValue {
  readonly locale: Locale;
  readonly setLocale: (locale: Locale) => void;
  readonly t: (key: MessageKey, params?: MessageParams) => string;
  readonly tn: (key: PluralKey, count: number, params?: MessageParams) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

/**
 * 必须挂在 <BrowserRouter> 内：首帧从 `?locale=` 取初值后把该参数从 URL 清掉（replace，不留历史），
 * 之后以 localStorage 持久化的选择为准，并同步 `<html lang>`。
 */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [locale, setLocale] = useState<Locale>(
    () => parseLocaleParam(searchParams.get('locale')) ?? readStoredLocale() ?? DEFAULT_LOCALE,
  );

  useEffect(() => {
    if (!searchParams.has('locale')) return;
    setSearchParams(
      (prev) => {
        prev.delete('locale');
        return prev;
      },
      { replace: true },
    );
    // 只处理首帧带入的参数，后续渲染不再触碰 URL
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    writeStoredLocale(locale);
  }, [locale]);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale,
      t: (key, params) => translate(locale, key, params),
      tn: (key, count, params) => translatePlural(locale, key, count, params),
    }),
    [locale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const context = useContext(LocaleContext);
  if (!context) throw new Error('useLocale 必须在 <LocaleProvider> 内使用');
  return context;
}

export interface EntityName {
  /** 当前语言的名字；该语言缺名时回落到另一语言 */
  readonly primary: string;
  /** 另一语言的名字，为空则不显示 */
  readonly secondary: string;
}

/** 列表 / 详情 / 搜索 / 链接文字统一经此取显示名：当前语言为主、另一语言为副 */
export function useEntityName(nameZh: string, nameEn = ''): EntityName {
  const { locale } = useLocale();
  if (locale === 'en-US' && nameEn !== '') return { primary: nameEn, secondary: nameZh };
  return { primary: nameZh, secondary: locale === 'en-US' ? '' : nameEn };
}
