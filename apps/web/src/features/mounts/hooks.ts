import { useQuery } from '@tanstack/react-query';

import { fetchMounts, type MountListParams } from './api';

export function useMounts(params: MountListParams) {
  return useQuery({
    queryKey: ['mounts', params],
    queryFn: () => fetchMounts(params),
  });
}
