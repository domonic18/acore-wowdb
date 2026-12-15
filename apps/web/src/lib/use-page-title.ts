import { useEffect } from 'react';

import { pickText, useLocale } from './i18n';
import { SITE_TITLE } from './site';

/** 浏览器标签标题：子页传分区名或实体名，首页不传；语言切换时随之更新 */
export function usePageTitle(title?: string): void {
  const { locale } = useLocale();
  useEffect(() => {
    const siteTitle = pickText(SITE_TITLE, locale);
    document.title = title ? `${title} - ${siteTitle}` : siteTitle;
  }, [title, locale]);
}
