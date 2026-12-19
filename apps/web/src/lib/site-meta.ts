import type { SiteMeta } from '@acore-wowdb/shared';
import { useQuery } from '@tanstack/react-query';

import { apiGet } from './api';

export type { SiteMeta };

export function getSiteMeta(): Promise<SiteMeta> {
  return apiGet<SiteMeta>('/site');
}

/** 页脚 / 首页共用的站点元信息；版本键随同步变化，5 分钟内视为新鲜 */
export function useSiteMeta() {
  return useQuery({
    queryKey: ['site', 'meta'],
    queryFn: getSiteMeta,
    staleTime: 5 * 60_000,
  });
}
