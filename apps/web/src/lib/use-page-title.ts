import { useEffect } from 'react';

import { SITE_NAME } from './site';

/** 浏览器标签标题：子页传分区名或实体名，首页不传 */
export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = title ? `${title} - ${SITE_NAME}` : SITE_NAME;
  }, [title]);
}
