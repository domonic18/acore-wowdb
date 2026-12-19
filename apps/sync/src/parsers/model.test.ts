import { describe, expect, it } from 'vitest';

import {
  buildItemModelIndex,
  modelDirOf,
  modelFileKey,
  parseM2TextureDefs,
  resolveCreatureModel,
  resolveCreatureTextures,
  resolveItemModel,
  resolveItemTextures,
  stripModelExtension,
  type M2TextureDef,
} from './model.js';

interface TextureSpec {
  readonly type: number;
  readonly filename: string;
}

/** 构造迷你 M2（仅头部贴图表有效）：magic + version + count/offset + 贴图条目 + 字符串区 */
function buildM2(specs: readonly TextureSpec[], version = 264): Buffer {
  const tableOffset = 0x80;
  const tableSize = specs.length * 16;
  const stringsOffset = tableOffset + tableSize;
  let stringsSize = 0;
  for (const spec of specs) stringsSize += Buffer.byteLength(spec.filename, 'latin1') + 1;
  const buffer = Buffer.alloc(stringsOffset + stringsSize);
  buffer.write('MD20', 0, 'latin1');
  buffer.writeUInt32LE(version, 4);
  const [countOffset, offsetField] = version >= 264 ? [0x50, 0x54] : [0x54, 0x58];
  buffer.writeUInt32LE(specs.length, countOffset);
  buffer.writeUInt32LE(tableOffset, offsetField);
  let cursor = stringsOffset;
  specs.forEach((spec, index) => {
    const base = tableOffset + index * 16;
    buffer.writeUInt32LE(spec.type, base);
    const bytes = Buffer.from(spec.filename, 'latin1');
    buffer.writeUInt32LE(bytes.length + 1, base + 8);
    buffer.writeUInt32LE(cursor, base + 12);
    bytes.copy(buffer, cursor);
    buffer[cursor + bytes.length] = 0;
    cursor += bytes.length + 1;
  });
  return buffer;
}

describe('parseM2TextureDefs', () => {
  it('当 v264 头部时应从 0x50/0x54 读取贴图表并去除尾部 NUL', () => {
    const defs = parseM2TextureDefs(
      buildM2([
        { type: 0, filename: 'Creature\\Foo\\bar.blp' },
        { type: 11, filename: 'skin1' },
      ]),
    );
    expect(defs).toEqual([
      { type: 0, filename: 'Creature\\Foo\\bar.blp' },
      { type: 11, filename: 'skin1' },
    ]);
  });

  it('当 v263 头部时应从 0x54/0x58 读取贴图表', () => {
    const defs = parseM2TextureDefs(buildM2([{ type: 2, filename: '' }], 263));
    expect(defs).toEqual([{ type: 2, filename: '' }]);
  });

  it('当魔数不符或长度不足时应返回 null', () => {
    expect(parseM2TextureDefs(Buffer.alloc(0x60))).toBeNull();
    expect(parseM2TextureDefs(Buffer.from('MD20'))).toBeNull();
  });

  it('当贴图表越界时应返回 null', () => {
    const buffer = buildM2([{ type: 0, filename: 'a' }]);
    buffer.writeUInt32LE(0x10000, 0x50);
    expect(parseM2TextureDefs(buffer)).toBeNull();
  });
});

describe('modelFileKey / stripModelExtension', () => {
  it.each([
    ['Item\\ObjectComponents\\Shoulder\\Foo.M2', 'item/objectcomponents/shoulder/foo.m2'],
    ['/Creature//Bar/Bar.m2', 'creature/bar/bar.m2'],
    ['  Spell\\A.blp  ', 'spell/a.blp'],
  ])('当路径为 %s 时应规范化为 %s', (input, expected) => {
    expect(modelFileKey(input)).toBe(expected);
  });

  it.each([
    ['item/foo.m2', 'item/foo'],
    ['item/foo.mdx', 'item/foo'],
    ['item/foo00.skin', 'item/foo00'],
    ['item/foo.blp', 'item/foo'],
    ['item/foo', 'item/foo'],
  ])('当键为 %s 时应去扩展名为 %s', (input, expected) => {
    expect(stripModelExtension(input)).toBe(expected);
  });
});

describe('buildItemModelIndex / resolveItemModel', () => {
  const fileKeys = [
    'item/objectcomponents/weapon/sword_01_hum.m2',
    'item/objectcomponents/weapon/sword_01_huf.m2',
    'item/objectcomponents/weapon/sword_01_gnm.m2',
    'item/objectcomponents/weapon/axe_01_dwf.m2',
    'item/objectcomponents/weapon/axe_01_gnm.m2',
    'item/objectcomponents/shoulder/helm.m2',
    'item/icon/notamodel.m2',
  ];

  it('当主干精确命中时应返回对应模型键', () => {
    const index = buildItemModelIndex(fileKeys);
    expect(resolveItemModel(['helm', ''], index)).toBe('item/objectcomponents/shoulder/helm');
  });

  it('当无精确主干时应按 hum → huf → 字典序选择变体', () => {
    const index = buildItemModelIndex(fileKeys);
    expect(resolveItemModel(['sword_01', ''], index)).toBe(
      'item/objectcomponents/weapon/sword_01_hum',
    );
    expect(resolveItemModel(['axe_01', ''], index)).toBe('item/objectcomponents/weapon/axe_01_dwf');
  });

  it('当第一个模型名未命中时应尝试第二个', () => {
    const index = buildItemModelIndex(fileKeys);
    expect(resolveItemModel(['missing', 'helm.mdx'], index)).toBe(
      'item/objectcomponents/shoulder/helm',
    );
  });

  it('当全部未命中时应返回 null', () => {
    const index = buildItemModelIndex(fileKeys);
    expect(resolveItemModel(['notamodel2', ''], index)).toBeNull();
  });
});

describe('resolveCreatureModel', () => {
  const fileKeys = new Set(['creature/bear/bear.m2', 'creature/bear/bear00.skin']);

  it('当 ModelPath 含分隔符且 m2 与皮肤都在时应返回路径键', () => {
    expect(resolveCreatureModel('Creature\\Bear\\Bear.m2', fileKeys)).toBe('creature/bear/bear');
  });

  it('当 ModelPath 不含分隔符时应补 creature/ 前缀', () => {
    expect(
      resolveCreatureModel('bear', new Set(['creature/bear.m2', 'creature/bear00.skin'])),
    ).toBe('creature/bear');
  });

  it('当缺少皮肤文件时应返回 null', () => {
    expect(
      resolveCreatureModel('Creature\\Bear\\Bear.m2', new Set(['creature/bear/bear.m2'])),
    ).toBeNull();
  });
});

describe('resolveItemTextures', () => {
  const modelDir = 'item/objectcomponents/weapon';
  const fileKeys = new Set([
    'item/objectcomponents/weapon/sword.blp',
    'item/objectcomponents/weapon/tex1.blp',
    'item/objectcomponents/weapon/tex2.blp',
    'item/objectcomponents/weapon/hilt.blp',
  ]);

  it('当 type 0 直接路径与 type 2 顺序消费时应解析出对应槽位', () => {
    const defs: M2TextureDef[] = [
      { type: 0, filename: 'Item\\ObjectComponents\\Weapon\\hilt.blp' },
      { type: 2, filename: '' },
      { type: 2, filename: '' },
      { type: 6, filename: 'ignored' },
    ];
    expect(resolveItemTextures(defs, ['tex1', 'tex2'], modelDir, fileKeys)).toEqual([
      { slot: 0, key: 'item/objectcomponents/weapon/hilt' },
      { slot: 1, key: 'item/objectcomponents/weapon/tex1' },
      { slot: 2, key: 'item/objectcomponents/weapon/tex2' },
    ]);
  });

  it('当贴图名不在 MPQ 文件集合时应跳过该槽', () => {
    const defs: M2TextureDef[] = [
      { type: 2, filename: '' },
      { type: 2, filename: '' },
    ];
    expect(resolveItemTextures(defs, ['tex1', 'missing'], modelDir, fileKeys)).toEqual([
      { slot: 0, key: 'item/objectcomponents/weapon/tex1' },
    ]);
  });

  it('当裸文件名应优先按模型目录拼接', () => {
    const defs: M2TextureDef[] = [{ type: 0, filename: 'sword' }];
    expect(resolveItemTextures(defs, [], modelDir, fileKeys)).toEqual([
      { slot: 0, key: 'item/objectcomponents/weapon/sword' },
    ]);
  });
});

describe('resolveCreatureTextures', () => {
  const modelDir = 'creature/bear';
  const fileKeys = new Set([
    'creature/bear/bear_skin1.blp',
    'creature/bear/bear_skin2.blp',
    'creature/bear/bear_extra.blp',
    'creature/bear/embedded.blp',
  ]);

  it('当 type 11/12/13 时应按序消费 TextureVariation 并跳过其他类型', () => {
    const defs: M2TextureDef[] = [
      { type: 0, filename: '' },
      { type: 11, filename: '' },
      { type: 12, filename: '' },
    ];
    expect(
      resolveCreatureTextures(defs, ['bear_skin1', 'bear_skin2', ''], modelDir, fileKeys),
    ).toEqual([
      { slot: 1, key: 'creature/bear/bear_skin1' },
      { slot: 2, key: 'creature/bear/bear_skin2' },
    ]);
  });

  it('当槽位变体为空时应回退 M2 自带文件名', () => {
    const defs: M2TextureDef[] = [{ type: 11, filename: 'embedded' }];
    expect(resolveCreatureTextures(defs, [''], modelDir, fileKeys)).toEqual([
      { slot: 0, key: 'creature/bear/embedded' },
    ]);
  });

  it('当变体贴图不在 MPQ 文件集合时应跳过该槽', () => {
    const defs: M2TextureDef[] = [{ type: 11, filename: '' }];
    expect(resolveCreatureTextures(defs, ['nope'], modelDir, fileKeys)).toEqual([]);
  });
});

describe('modelDirOf', () => {
  it('当路径含目录时应返回目录部分', () => {
    expect(modelDirOf('item/objectcomponents/weapon/sword')).toBe('item/objectcomponents/weapon');
    expect(modelDirOf('root')).toBe('');
  });
});
