import { describe, expect, it } from 'vitest';

import type { LiveDisplayIds } from '../extractors/live.extractor.js';
import type { ModelDbcTables } from '../extractors/model.extractor.js';
import { buildItemModelIndex, type M2TextureDef } from '../parsers/model.js';
import { buildModelRecords, collectModelCandidates } from './model.builder.js';

const FILE_KEYS = new Set([
  'item/objectcomponents/weapon/sword.m2',
  'item/objectcomponents/weapon/sword00.skin',
  'item/objectcomponents/weapon/sword_hum.m2',
  'item/objectcomponents/weapon/sword_hum00.skin',
  'item/objectcomponents/weapon/blade_hum.m2',
  'item/objectcomponents/weapon/blade_hum00.skin',
  'item/objectcomponents/weapon/sword_tex.blp',
  'item/objectcomponents/weapon/sword_hilt.blp',
  'creature/bear/bear.m2',
  'creature/bear/bear00.skin',
  'creature/bear/bear_black.blp',
  'item/objectcomponents/weapon/noskin.m2',
]);

const TABLES: ModelDbcTables = {
  itemDisplays: new Map([
    [
      100,
      {
        id: 100,
        modelNames: ['sword', ''],
        modelTextures: ['sword_tex', ''],
      },
    ],
    [
      101,
      {
        id: 101,
        modelNames: ['sword', ''],
        modelTextures: ['sword_tex', ''],
      },
    ],
    [
      102,
      {
        id: 102,
        modelNames: ['noskin', ''],
        modelTextures: ['', ''],
      },
    ],
    [
      103,
      {
        id: 103,
        modelNames: ['blade', ''],
        modelTextures: ['sword_tex', ''],
      },
    ],
  ]),
  creatureDisplays: new Map([
    [200, { id: 200, modelId: 5, extendedDisplayInfoId: 0, variations: ['bear_black', '', ''] }],
    [201, { id: 201, modelId: 5, extendedDisplayInfoId: 1, variations: ['', '', ''] }],
    [202, { id: 202, modelId: 99, extendedDisplayInfoId: 0, variations: ['', '', ''] }],
  ]),
  creatureModelPaths: new Map([
    [5, 'Creature\\Bear\\Bear.m2'],
    [99, 'Creature\\Missing\\Missing.m2'],
  ]),
};

const LIVE: LiveDisplayIds = {
  itemDisplayIds: new Set([103, 100, 102, 999]),
  creatureDisplayIds: new Set([202, 200, 201, 888]),
};

describe('collectModelCandidates', () => {
  const context = { fileKeys: FILE_KEYS, itemModelIndex: buildItemModelIndex(FILE_KEYS) };

  it('当线上 display 存在可用模型时应生成候选并统计不可用 display', () => {
    const result = collectModelCandidates(TABLES, LIVE, context);
    expect(result.candidates).toEqual([
      // 100 精确命中 sword；103 命中变体 blade_hum；102 缺 skin；999 不在 DBC
      { kind: 'item', displayId: 100, modelKey: 'item/objectcomponents/weapon/sword' },
      { kind: 'item', displayId: 103, modelKey: 'item/objectcomponents/weapon/blade_hum' },
      // 200 解析到生物模型；201 人形角色模型；202 路径缺文件；888 不在 DBC
      { kind: 'creature', displayId: 200, modelKey: 'creature/bear/bear' },
    ]);
    expect(result.skipped).toEqual({ itemDisplays: 2, creatureDisplays: 3 });
  });
});

describe('buildModelRecords', () => {
  const candidates = collectModelCandidates(TABLES, LIVE, {
    fileKeys: FILE_KEYS,
    itemModelIndex: buildItemModelIndex(FILE_KEYS),
  }).candidates;
  const textureDefs = new Map<string, readonly M2TextureDef[]>([
    [
      'item/objectcomponents/weapon/sword',
      [
        { type: 0, filename: 'Item\\ObjectComponents\\Weapon\\sword_hilt.blp' },
        { type: 2, filename: '' },
      ],
    ],
    ['item/objectcomponents/weapon/blade_hum', [{ type: 2, filename: '' }]],
    ['creature/bear/bear', [{ type: 11, filename: '' }]],
  ]);

  it('当候选与 M2 贴图表齐备时应生成 wowdb_models 行', () => {
    const result = buildModelRecords(candidates, {
      tables: TABLES,
      fileKeys: FILE_KEYS,
      textureDefs,
    });
    expect(result.unreadableModels).toBe(0);
    expect(result.models).toEqual([
      {
        kind: 'item',
        display_id: 100,
        m2_key: 'item/objectcomponents/weapon/sword',
        skin_key: 'item/objectcomponents/weapon/sword00',
        textures_json: [
          { slot: 0, key: 'item/objectcomponents/weapon/sword_hilt' },
          { slot: 1, key: 'item/objectcomponents/weapon/sword_tex' },
        ],
      },
      {
        kind: 'item',
        display_id: 103,
        m2_key: 'item/objectcomponents/weapon/blade_hum',
        skin_key: 'item/objectcomponents/weapon/blade_hum00',
        textures_json: [{ slot: 0, key: 'item/objectcomponents/weapon/sword_tex' }],
      },
      {
        kind: 'creature',
        display_id: 200,
        m2_key: 'creature/bear/bear',
        skin_key: 'creature/bear/bear00',
        textures_json: [{ slot: 0, key: 'creature/bear/bear_black' }],
      },
    ]);
  });

  it('当某个候选的 M2 贴图表缺失时应计入 unreadableModels 并跳过该行', () => {
    const partial = new Map(textureDefs);
    partial.delete('creature/bear/bear');
    const result = buildModelRecords(candidates, {
      tables: TABLES,
      fileKeys: FILE_KEYS,
      textureDefs: partial,
    });
    expect(result.unreadableModels).toBe(1);
    expect(result.models.map((model) => model.display_id)).toEqual([100, 103]);
  });
});
