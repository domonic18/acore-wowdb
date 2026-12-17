import type { TrafficExport } from '@acore-wowdb/shared';

import { apiGetRaw } from '../../lib/api';

export type { TrafficExport };

export interface TrafficRange {
  readonly from: Date;
  readonly to: Date;
}

/** 契约 v1 导出端点：与门户拉取的是同一个接口，令牌经 Authorization 头随请求发送 */
export function fetchTrafficExport(token: string, range: TrafficRange): Promise<TrafficExport> {
  return apiGetRaw<TrafficExport>(
    '/api/internal/traffic',
    { from: range.from.toISOString(), to: range.to.toISOString() },
    { headers: { Authorization: `Bearer ${token}` } },
  );
}
