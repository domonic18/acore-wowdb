import type {
  EntitySound,
  PaginatedResult,
  SoundDetail,
  SoundListQuery,
  SoundSummary,
} from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import * as soundRepo from '../repositories/sound.repo.js';
import type { SoundEntityKind } from '../repositories/sound.repo.js';
import { getOrSetCached } from './cache.service.js';

export async function listSounds(query: SoundListQuery): Promise<PaginatedResult<SoundSummary>> {
  return soundRepo.listSounds(query);
}

export async function getSoundDetail(id: number): Promise<SoundDetail> {
  const detail = await getOrSetCached(`sound:${id}`, () => soundRepo.findSoundById(id));
  if (!detail) {
    throw AppError.notFound(`声音 ${id} 不存在`);
  }
  return detail;
}

/** 实体详情内嵌声音列表：NPC / 法术 / 物品详情服务装配时调用，独立缓存避免污染实体详情缓存 */
export async function getEntitySounds(kind: SoundEntityKind, id: number): Promise<EntitySound[]> {
  const sounds = await getOrSetCached(`sound:${kind}:${id}`, () =>
    soundRepo.findEntitySounds(kind, id),
  );
  return sounds ?? [];
}
