import type { MountListQuery, MountSummary, PaginatedResult } from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type MountListParams = Partial<MountListQuery>;

export function fetchMounts(params: MountListParams = {}): Promise<PaginatedResult<MountSummary>> {
  return apiGet<PaginatedResult<MountSummary>>('/mounts', {
    q: params.q,
    mountType: params.mountType,
    side: params.side,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}
