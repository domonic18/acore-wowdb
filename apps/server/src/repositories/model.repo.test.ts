import { describe, expect, it } from 'vitest';

import { toEntityModel } from './model.repo.js';

const ROW = {
  m2_key: 'item/objectcomponents/weapon/sword',
  skin_key: 'item/objectcomponents/weapon/sword00',
  textures_json: [{ slot: 1, key: 'item/objectcomponents/weapon/sword_tex' }],
};

describe('toEntityModel', () => {
  it('当 textures_json 为数组或 JSON 字符串时应映射为 camelCase 模型引用', () => {
    expect(toEntityModel(ROW)).toEqual({
      m2Key: ROW.m2_key,
      skinKey: ROW.skin_key,
      textures: [{ slot: 1, key: 'item/objectcomponents/weapon/sword_tex' }],
    });
    expect(toEntityModel({ ...ROW, textures_json: JSON.stringify(ROW.textures_json) })).toEqual({
      m2Key: ROW.m2_key,
      skinKey: ROW.skin_key,
      textures: [{ slot: 1, key: 'item/objectcomponents/weapon/sword_tex' }],
    });
  });

  it('当 textures_json 为 null 时应回落为空纹理列表', () => {
    expect(toEntityModel({ ...ROW, textures_json: null }).textures).toEqual([]);
  });
});
