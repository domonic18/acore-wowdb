import type { TooltipEntityType } from '@acore-wowdb/shared';
import { useQuery } from '@tanstack/react-query';

import { fetchTooltip } from './api';

export function useTooltip(type: TooltipEntityType, id: number, enabled: boolean) {
  return useQuery({
    queryKey: ['tooltip', type, id],
    queryFn: () => fetchTooltip(type, id),
    enabled: enabled && id > 0,
    staleTime: 5 * 60 * 1000,
  });
}
