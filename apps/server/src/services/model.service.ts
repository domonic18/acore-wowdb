import type { EntityModel, ModelKind } from '@acore-wowdb/shared';

import * as modelRepo from '../repositories/model.repo.js';
import { getOrSetCached } from './cache.service.js';

/** 实体详情内嵌 3D 模型引用：按 display_id 查 wowdb_models，displayId 为 0 / null 或未命中返回 null */
export async function getEntityModel(
  kind: ModelKind,
  displayId: number | null,
): Promise<EntityModel | null> {
  if (displayId === null || displayId <= 0) return null;
  return getOrSetCached(`model:${kind}:${displayId}`, () => modelRepo.findModel(kind, displayId));
}
