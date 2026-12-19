import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  buildPreviewRecords,
  previewImageKey,
  previewImageLabel,
  previewMediaType,
  resolvePreviewTargets,
  type PreviewLiveSets,
  type PreviewResourceImages,
} from './preview.js';

const LIVE: PreviewLiveSets = {
  items: new Set([91000, 98550]),
  spells: new Set([80000]),
  creatures: new Set([9140000]),
};

function sha1Short(text: string): string {
  return createHash('sha1').update(text).digest('hex').slice(0, 20);
}

describe('previewMediaType', () => {
  it.each([
    ['a/b/图片.PNG', 'image/png'],
    ['a/b/动图.gif', 'image/gif'],
    ['a/b/photo.jpg', 'image/jpeg'],
    ['a/b/photo.JPEG', 'image/jpeg'],
    ['a/b/x.webp', 'image/webp'],
  ])('当路径为 %s 时应识别为 %s', (path, expected) => {
    expect(previewMediaType(path)).toBe(expected);
  });

  it.each(['a/b.bmp', 'a/b.tga', 'a/noext', 'a/.png'])('当路径 %s 不支持时应返回 null', (path) => {
    expect(previewMediaType(path)).toBeNull();
  });
});

describe('previewImageKey', () => {
  it('当路径合法时应返回「源种类/哈希.扩展名」且同一路径稳定', () => {
    const key = previewImageKey('mount', 'sources/mounts/foo/冬脉.png');
    expect(key).toBe(`mount/${sha1Short('sources/mounts/foo/冬脉.png')}.png`);
    expect(previewImageKey('mount', 'sources/mounts/foo/冬脉.png')).toBe(key);
  });

  it('当源种类或路径不同时应生成不同键', () => {
    const path = 'sources/x/a.png';
    expect(previewImageKey('mount', path)).not.toBe(previewImageKey('pet', path));
    expect(previewImageKey('mount', path)).not.toBe(previewImageKey('mount', 'sources/x/b.png'));
  });

  it('当扩展名为大写时应小写化', () => {
    expect(previewImageKey('npc', 'sources/npcs/x/A.PNG')).toMatch(/^npc\/[0-9a-f]{20}\.png$/);
  });
});

describe('previewImageLabel', () => {
  it.each([
    ['冬脉符文牡鹿.png', '冬脉符文牡鹿'],
    ['sources/npcs/x/兽人猪NPC.gif', '兽人猪NPC'],
    ['noext', 'noext'],
    ['  空格.png', '空格'],
  ])('当输入 %j 时应得到 %j', (input, expected) => {
    expect(previewImageLabel(input)).toBe(expected);
  });

  it('当标签超长时应截断到 255 字符', () => {
    expect(previewImageLabel(`${'长'.repeat(300)}.png`)).toHaveLength(255);
  });
});

describe('resolvePreviewTargets', () => {
  it('当多个目标都在线上时应按 item → npc → spell 顺序返回', () => {
    expect(
      resolvePreviewTargets({ targets: { itemId: 91000, npcId: 9140000, spellId: 80000 } }, LIVE),
    ).toEqual([
      { entityKind: 'item', entityId: 91000 },
      { entityKind: 'npc', entityId: 9140000 },
      { entityKind: 'spell', entityId: 80000 },
    ]);
  });

  it('当目标不在线上或为 null 时应被过滤', () => {
    expect(
      resolvePreviewTargets({ targets: { itemId: 123, npcId: 9140000, spellId: null } }, LIVE),
    ).toEqual([{ entityKind: 'npc', entityId: 9140000 }]);
  });

  it('当全部目标都不在线上时应返回空数组', () => {
    expect(resolvePreviewTargets({ targets: { itemId: 1, npcId: 2, spellId: 3 } }, LIVE)).toEqual(
      [],
    );
  });
});

describe('buildPreviewRecords', () => {
  const mount: PreviewResourceImages = {
    kind: 'mount',
    id: 3,
    name: '梦光符文牡鹿',
    targets: { spellId: 80000, itemId: 91000, npcId: 9140000 },
    images: [
      { relativePath: 'sources/mounts/foo/冬脉.png', name: '冬脉.png' },
      { relativePath: 'sources/mounts/foo/动图.gif', name: '动图.gif' },
    ],
  };

  it('当资源有多个线上目标时应为每个实体各生成一组行且 sort_order 从 0 递增', () => {
    const { records, stats } = buildPreviewRecords([mount], LIVE);
    expect(records).toHaveLength(6);
    expect(stats).toMatchObject({
      mappedResources: 1,
      unmappedResources: 0,
      records: 6,
      entities: 3,
      itemRecords: 2,
      npcRecords: 2,
      spellRecords: 2,
    });
    const itemRows = records.filter((row) => row.entity_kind === 'item');
    expect(itemRows.map((row) => row.sort_order)).toEqual([0, 1]);
    expect(itemRows.map((row) => row.media_type)).toEqual(['image/png', 'image/gif']);
    expect(itemRows[0]).toMatchObject({
      entity_kind: 'item',
      entity_id: 91000,
      image_key: previewImageKey('mount', 'sources/mounts/foo/冬脉.png'),
      label: '冬脉',
      source_kind: 'mount',
      source_id: 3,
      source_path: 'sources/mounts/foo/冬脉.png',
    });
  });

  it('当资源无线上目标时应整体跳过并计入 unmappedResources', () => {
    const pet: PreviewResourceImages = {
      kind: 'pet',
      id: 1,
      name: '龙宝宝宠物',
      targets: { spellId: null, itemId: null, npcId: null },
      images: [{ relativePath: 'sources/pets/x/a.gif', name: 'a.gif' }],
    };
    const { records, stats } = buildPreviewRecords([pet], LIVE);
    expect(records).toEqual([]);
    expect(stats).toMatchObject({ mappedResources: 0, unmappedResources: 1, records: 0 });
  });

  it('当资源列表乱序时应按（mount, pet, npc）→ id 排序', () => {
    const npc: PreviewResourceImages = {
      kind: 'npc',
      id: 1,
      name: '戈隆',
      targets: { spellId: null, itemId: null, npcId: 9140000 },
      images: [{ relativePath: 'sources/npcs/x/a.png', name: 'a.png' }],
    };
    const pet: PreviewResourceImages = {
      kind: 'pet',
      id: 2,
      name: '繁花古树',
      targets: { spellId: null, itemId: 98550, npcId: null },
      images: [{ relativePath: 'sources/pets/x/p.png', name: 'p.png' }],
    };
    const { records } = buildPreviewRecords([npc, mount, pet], LIVE);
    const order = records
      .filter(
        (row) => row.entity_kind === 'npc' || row.entity_id === 98550 || row.entity_id === 91000,
      )
      .map((row) => `${row.source_kind}:${row.source_id}:${row.entity_kind}:${row.entity_id}`);
    expect(order[0]).toBe('mount:3:item:91000');
    expect(records.find((row) => row.source_kind === 'pet')?.entity_id).toBe(98550);
    expect(records.find((row) => row.source_kind === 'npc')?.entity_id).toBe(9140000);
  });

  it('当同一实体出现相同 image_key 时应去重只保留先出现者', () => {
    const duplicate: PreviewResourceImages = {
      kind: 'pet',
      id: 9,
      name: '重复',
      targets: { spellId: null, itemId: 91000, npcId: null },
      images: [{ relativePath: 'sources/mounts/foo/冬脉.png', name: '冬脉.png' }],
    };
    // 同一 relativePath 但源种类不同 → image_key 不同，不算重复
    const sameKind: PreviewResourceImages = {
      ...mount,
      id: 10,
      images: [mount.images[0]!, mount.images[0]!],
    };
    const { records, stats } = buildPreviewRecords([mount, duplicate, sameKind], LIVE);
    expect(stats.duplicateImages).toBeGreaterThan(0);
    const itemKeys = records
      .filter((row) => row.entity_kind === 'item' && row.entity_id === 91000)
      .map((row) => row.image_key);
    expect(new Set(itemKeys).size).toBe(itemKeys.length);
  });

  it('当图片格式不支持时应跳过并计入 unsupportedImages', () => {
    const res: PreviewResourceImages = {
      kind: 'pet',
      id: 5,
      name: 'x',
      targets: { spellId: null, itemId: 98550, npcId: null },
      images: [
        { relativePath: 'sources/pets/x/a.bmp', name: 'a.bmp' },
        { relativePath: 'sources/pets/x/b.png', name: 'b.png' },
      ],
    };
    const { records, stats } = buildPreviewRecords([res], LIVE);
    expect(records).toHaveLength(1);
    expect(records[0]?.media_type).toBe('image/png');
    expect(stats).toMatchObject({ unsupportedImages: 1, resourceImages: 2 });
  });
});
