import type { TooltipEntityType, TooltipPayload } from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export function fetchTooltip(type: TooltipEntityType, id: number): Promise<TooltipPayload> {
  return apiGet<TooltipPayload>(`/tooltip/${type}/${id}`);
}
