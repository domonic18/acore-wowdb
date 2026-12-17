import type { EntityPreview, PreviewEntityKind } from '@acore-wowdb/shared';

import * as previewRepo from '../repositories/preview.repo.js';
import { getOrSetCached } from './cache.service.js';

/** 实体详情内嵌生态预览图列表：物品 / NPC / 法术详情服务装配时调用，独立缓存避免污染实体详情缓存 */
export async function getEntityPreviews(
  kind: PreviewEntityKind,
  id: number,
): Promise<EntityPreview[]> {
  if (id <= 0) return [];
  const previews = await getOrSetCached(`previews:${kind}:${id}`, () =>
    previewRepo.findPreviews(kind, id),
  );
  return previews ?? [];
}
