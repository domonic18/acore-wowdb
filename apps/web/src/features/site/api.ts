import type { SiteMeta } from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type { SiteMeta };

export function getSiteMeta(): Promise<SiteMeta> {
  return apiGet<SiteMeta>('/site');
}
