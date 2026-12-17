import { useQuery } from '@tanstack/react-query';

import { fetchTrafficExport, type TrafficRange } from './api';

/** 导出载荷：令牌为空不发请求；401 / 404 等由页面按状态码分流，不自动重试 */
export function useTrafficExport(token: string, range: TrafficRange) {
  return useQuery({
    queryKey: ['traffic', 'export', token, range.from.getTime(), range.to.getTime()],
    queryFn: () => fetchTrafficExport(token, range),
    enabled: token !== '',
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 60_000,
  });
}
