import { describe, expect, it } from 'vitest';

import { entityModelSchema, modelTexturesSchema } from './model.js';

describe('entityModelSchema', () => {
  it('当提供合法 m2Key / skinKey / textures 时应解析成功', () => {
    const parsed = entityModelSchema.parse({
      m2Key: 'item/objectcomponents/weapon/sword_1h/sword1h_01',
      skinKey: 'item/objectcomponents/weapon/sword_1h/sword1h_0100',
      textures: [{ slot: 0, key: 'item/objectcomponents/weapon/sword_1h/sword1h_01' }],
    });
    expect(parsed.textures).toHaveLength(1);
    expect(parsed.textures[0]?.slot).toBe(0);
  });

  it.each([
    ['空 m2Key', { m2Key: '', skinKey: 'a', textures: [] }],
    ['空 skinKey', { m2Key: 'a', skinKey: '', textures: [] }],
    ['slot 越界', { m2Key: 'a', skinKey: 'b', textures: [{ slot: 32, key: 'c' }] }],
    ['slot 为负', { m2Key: 'a', skinKey: 'b', textures: [{ slot: -1, key: 'c' }] }],
    ['key 为空', { m2Key: 'a', skinKey: 'b', textures: [{ slot: 0, key: '' }] }],
  ])('当 %s 时应拒绝解析', (_name, input) => {
    expect(entityModelSchema.safeParse(input).success).toBe(false);
  });

  it('当纹理数超过 32 时应拒绝解析', () => {
    const textures = Array.from({ length: 33 }, (_, i) => ({ slot: i % 32, key: `k${i}` }));
    expect(modelTexturesSchema.safeParse(textures).success).toBe(false);
  });
});
