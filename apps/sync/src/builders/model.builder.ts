import type { ModelsTable } from '@acore-wowdb/db';
import { modelTexturesSchema } from '@acore-wowdb/shared';

import type { LiveDisplayIds } from '../extractors/live.extractor.js';
import type { ModelDbcTables } from '../extractors/model.extractor.js';
import {
  modelDirOf,
  resolveCreatureModel,
  resolveCreatureTextures,
  resolveItemModel,
  resolveItemTextures,
  type ItemModelIndex,
  type M2TextureDef,
} from '../parsers/model.js';

export type ModelRecord = Omit<ModelsTable, 'id'>;
export type ModelKind = ModelsTable['kind'];

export interface ModelCandidate {
  readonly kind: ModelKind;
  readonly displayId: number;
  /** 不带扩展名的 M2 路径键 */
  readonly modelKey: string;
}

export interface ModelCollectSkipped {
  /** 线上物品 display 无可用模型（DBC 缺行 / m2 未命中 / skin 缺失） */
  readonly itemDisplays: number;
  /** 线上生物 display 无可用模型（DBC 缺行 / 人形角色模型 / ModelPath 未命中） */
  readonly creatureDisplays: number;
}

export interface ModelBuildSkipped extends ModelCollectSkipped {
  /** 候选模型 M2 无法读取或贴图表解析失败 */
  readonly unreadableModels: number;
}

export interface CollectModelCandidatesContext {
  readonly fileKeys: ReadonlySet<string>;
  readonly itemModelIndex: ItemModelIndex;
}

export interface CollectModelCandidatesResult {
  readonly candidates: ModelCandidate[];
  readonly skipped: ModelCollectSkipped;
}

/** 线上物品 / 生物 display → 可解析的模型候选（解析失败只计数，不算失败） */
export function collectModelCandidates(
  tables: ModelDbcTables,
  live: LiveDisplayIds,
  context: CollectModelCandidatesContext,
): CollectModelCandidatesResult {
  const candidates: ModelCandidate[] = [];
  let itemDisplays = 0;
  for (const displayId of [...live.itemDisplayIds].sort((a, b) => a - b)) {
    const display = tables.itemDisplays.get(displayId);
    if (!display) {
      itemDisplays += 1;
      continue;
    }
    const modelKey = resolveItemModel(display.modelNames, context.itemModelIndex);
    if (!modelKey || !context.fileKeys.has(`${modelKey}00.skin`)) {
      itemDisplays += 1;
      continue;
    }
    candidates.push({ kind: 'item', displayId, modelKey });
  }

  let creatureDisplays = 0;
  for (const displayId of [...live.creatureDisplayIds].sort((a, b) => a - b)) {
    const display = tables.creatureDisplays.get(displayId);
    if (!display || display.extendedDisplayInfoId !== 0) {
      creatureDisplays += 1;
      continue;
    }
    const modelPath = tables.creatureModelPaths.get(display.modelId);
    const modelKey = modelPath ? resolveCreatureModel(modelPath, context.fileKeys) : null;
    if (!modelKey) {
      creatureDisplays += 1;
      continue;
    }
    candidates.push({ kind: 'creature', displayId, modelKey });
  }

  return { candidates, skipped: { itemDisplays, creatureDisplays } };
}

export interface BuildModelRecordsContext {
  readonly tables: ModelDbcTables;
  readonly fileKeys: ReadonlySet<string>;
  /** modelKey → M2 贴图表（读取失败或解析失败的模型不在表内） */
  readonly textureDefs: ReadonlyMap<string, readonly M2TextureDef[]>;
}

export interface BuildModelRecordsResult {
  readonly models: ModelRecord[];
  readonly unreadableModels: number;
}

/** 候选 + M2 贴图表 → wowdb_models 行（textures_json 为 [{slot, key}] 去掉未解析纹理槽） */
export function buildModelRecords(
  candidates: readonly ModelCandidate[],
  context: BuildModelRecordsContext,
): BuildModelRecordsResult {
  const models: ModelRecord[] = [];
  let unreadableModels = 0;
  const sorted = [...candidates].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'item' ? -1 : 1;
    return a.displayId - b.displayId;
  });
  for (const candidate of sorted) {
    const defs = context.textureDefs.get(candidate.modelKey);
    if (!defs) {
      unreadableModels += 1;
      continue;
    }
    const modelDir = modelDirOf(candidate.modelKey);
    let textures;
    if (candidate.kind === 'item') {
      const display = context.tables.itemDisplays.get(candidate.displayId);
      if (!display) continue;
      textures = resolveItemTextures(defs, display.modelTextures, modelDir, context.fileKeys);
    } else {
      const display = context.tables.creatureDisplays.get(candidate.displayId);
      if (!display) continue;
      textures = resolveCreatureTextures(defs, display.variations, modelDir, context.fileKeys);
    }
    models.push({
      kind: candidate.kind,
      display_id: candidate.displayId,
      m2_key: candidate.modelKey,
      skin_key: `${candidate.modelKey}00`,
      textures_json: modelTexturesSchema.parse(textures),
    });
  }
  return { models, unreadableModels };
}
