import { useQuery } from '@tanstack/react-query';

import { fetchSoundDetail, fetchSounds, type SoundListParams } from './api';

const isEnabled = (id: number) => Number.isInteger(id) && id > 0;

export function useSounds(params: SoundListParams) {
  return useQuery({ queryKey: ['sounds', params], queryFn: () => fetchSounds(params) });
}

export function useSoundDetail(id: number) {
  return useQuery({
    queryKey: ['sound', id],
    queryFn: () => fetchSoundDetail(id),
    enabled: isEnabled(id),
  });
}
