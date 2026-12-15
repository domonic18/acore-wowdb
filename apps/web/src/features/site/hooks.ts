import { useQuery } from '@tanstack/react-query';

import { getSiteMeta } from './api';

/** 页脚 / 首页共用的站点元信息；版本键随同步变化，5 分钟内视为新鲜 */
export function useSiteMeta() {
  return useQuery({
    queryKey: ['site', 'meta'],
    queryFn: getSiteMeta,
    staleTime: 5 * 60_000,
  });
}
