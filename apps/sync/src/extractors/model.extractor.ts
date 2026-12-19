import { createHash } from 'node:crypto';

import type { DbcSource, OpenedDbc } from './dbc/dbc-source.js';
import {
  CREATURE_DISPLAY_INFO_FIELDS,
  CREATURE_DISPLAY_INFO_LAYOUT,
  CREATURE_MODEL_DATA_FIELDS,
  CREATURE_MODEL_DATA_LAYOUT,
  ITEM_DISPLAY_INFO_FIELDS,
  ITEM_DISPLAY_INFO_LAYOUT,
} from './dbc/layouts.js';

export interface ItemDisplayModel {
  readonly id: number;
  /** ItemDisplayInfo.ModelName_1 / _2（裸文件名，无路径分隔符） */
  readonly modelNames: readonly [string, string];
  /** ItemDisplayInfo.ModelTexture_1 / _2（M2 type 2 贴图槽按序消费） */
  readonly modelTextures: readonly [string, string];
}

export interface CreatureDisplayModel {
  readonly id: number;
  readonly modelId: number;
  /** 非 0 表示人形角色模型（character/<race>/<gender>），3D 模型管道跳过 */
  readonly extendedDisplayInfoId: number;
  /** CreatureDisplayInfo.TextureVariation_1..3 */
  readonly variations: readonly [string, string, string];
}

export interface ModelDbcTables {
  readonly itemDisplays: ReadonlyMap<number, ItemDisplayModel>;
  readonly creatureDisplays: ReadonlyMap<number, CreatureDisplayModel>;
  /** CreatureModelData ID → ModelPath */
  readonly creatureModelPaths: ReadonlyMap<number, string>;
}

export interface ModelSourceCounts {
  readonly itemDisplays: number;
  readonly creatureDisplays: number;
}

export interface ModelExtractionResult {
  readonly tables: ModelDbcTables;
  readonly dbcFingerprint: string;
  readonly sourceCounts: ModelSourceCounts;
}

/** 解析模型域 3 个 DBC 为纯内存表。纯函数：零数据库 / 零文件 I/O。 */
export function parseModelDbcTables(
  itemDisplayInfo: OpenedDbc,
  creatureDisplayInfo: OpenedDbc,
  creatureModelData: OpenedDbc,
): ModelDbcTables {
  const itemDisplays = new Map<number, ItemDisplayModel>();
  for (let row = 0; row < itemDisplayInfo.table.rowCount; row++) {
    const id = itemDisplayInfo.table.uint32(row, ITEM_DISPLAY_INFO_FIELDS.ID);
    itemDisplays.set(id, {
      id,
      modelNames: [
        itemDisplayInfo.table.string(row, ITEM_DISPLAY_INFO_FIELDS.MODEL_NAME_1).trim(),
        itemDisplayInfo.table.string(row, ITEM_DISPLAY_INFO_FIELDS.MODEL_NAME_2).trim(),
      ],
      modelTextures: [
        itemDisplayInfo.table.string(row, ITEM_DISPLAY_INFO_FIELDS.MODEL_TEXTURE_1).trim(),
        itemDisplayInfo.table.string(row, ITEM_DISPLAY_INFO_FIELDS.MODEL_TEXTURE_2).trim(),
      ],
    });
  }

  const creatureDisplays = new Map<number, CreatureDisplayModel>();
  for (let row = 0; row < creatureDisplayInfo.table.rowCount; row++) {
    const id = creatureDisplayInfo.table.uint32(row, CREATURE_DISPLAY_INFO_FIELDS.ID);
    creatureDisplays.set(id, {
      id,
      modelId: creatureDisplayInfo.table.uint32(row, CREATURE_DISPLAY_INFO_FIELDS.MODEL_ID),
      extendedDisplayInfoId: creatureDisplayInfo.table.uint32(
        row,
        CREATURE_DISPLAY_INFO_FIELDS.EXTENDED_DISPLAY_INFO_ID,
      ),
      variations: [
        creatureDisplayInfo.table
          .string(row, CREATURE_DISPLAY_INFO_FIELDS.TEXTURE_VARIATION_1)
          .trim(),
        creatureDisplayInfo.table
          .string(row, CREATURE_DISPLAY_INFO_FIELDS.TEXTURE_VARIATION_2)
          .trim(),
        creatureDisplayInfo.table
          .string(row, CREATURE_DISPLAY_INFO_FIELDS.TEXTURE_VARIATION_3)
          .trim(),
      ],
    });
  }

  const creatureModelPaths = new Map<number, string>();
  for (let row = 0; row < creatureModelData.table.rowCount; row++) {
    creatureModelPaths.set(
      creatureModelData.table.uint32(row, CREATURE_MODEL_DATA_FIELDS.ID),
      creatureModelData.table.string(row, CREATURE_MODEL_DATA_FIELDS.MODEL_PATH).trim(),
    );
  }

  return { itemDisplays, creatureDisplays, creatureModelPaths };
}

export async function extractModelDbcTables(dbcSource: DbcSource): Promise<ModelExtractionResult> {
  const [itemDisplayInfo, creatureDisplayInfo, creatureModelData] = await Promise.all([
    dbcSource.open(ITEM_DISPLAY_INFO_LAYOUT),
    dbcSource.open(CREATURE_DISPLAY_INFO_LAYOUT),
    dbcSource.open(CREATURE_MODEL_DATA_LAYOUT),
  ]);

  // 指纹列宽 64：ItemDisplayInfo 全量指纹 + 其余 2 个文件各自前 8 位再整体哈希
  const miscFingerprint = createHash('sha256')
    .update(
      [creatureDisplayInfo, creatureModelData]
        .map((opened) => `${opened.layout.name}=${opened.fingerprint.slice(0, 8)}`)
        .join(','),
    )
    .digest('hex')
    .slice(0, 24);

  return {
    tables: parseModelDbcTables(itemDisplayInfo, creatureDisplayInfo, creatureModelData),
    dbcFingerprint: `MD:${itemDisplayInfo.fingerprint},misc:${miscFingerprint}`,
    sourceCounts: {
      itemDisplays: itemDisplayInfo.table.rowCount,
      creatureDisplays: creatureDisplayInfo.table.rowCount,
    },
  };
}
