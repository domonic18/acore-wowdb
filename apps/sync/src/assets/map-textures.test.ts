import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { DecodedBlp } from '@acore-wowdb/shared';
import { afterEach, describe, expect, it } from 'vitest';

import { buildMpq } from '../../tests/helpers/mpq-builder.js';
import { encodeWdbc } from '../../tests/helpers/wdbc-builder.js';
import { wmaRow } from '../../tests/helpers/wdbc-fixtures.js';
import { InMemoryDbcSource } from '../extractors/dbc/dbc-source.js';
import { WORLD_MAP_AREA_LAYOUT } from '../extractors/dbc/layouts.js';
import {
  composeMapTexture,
  MAP_TILE_SIZE,
  MAP_TEXTURE_HEIGHT,
  MAP_TEXTURE_WIDTH,
  mapDirForAreaName,
  normalizeMapDirName,
  openMpqMapSource,
  parseWorldMapAreaRows,
  parseWorldMapFileEntry,
  planMapTextures,
} from './map-textures.js';

const SAMPLE_BOUNDS = { yMax: 2000, yMin: 1000, xMax: 3000, xMin: 1000 };

const tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

function tileFiles(prefix: string, tiles: readonly number[]): string[] {
  return tiles.map((tile) => `${prefix}${tile}`);
}

function solidTile(r: number, g: number, b: number): DecodedBlp {
  const rgba = new Uint8Array(MAP_TILE_SIZE * MAP_TILE_SIZE * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = r;
    rgba[i + 1] = g;
    rgba[i + 2] = b;
    rgba[i + 3] = 255;
  }
  return { width: MAP_TILE_SIZE, height: MAP_TILE_SIZE, rgba };
}

function pixelAt(rgba: Uint8Array, x: number, y: number): number[] {
  const offset = (y * MAP_TEXTURE_WIDTH + x) * 4;
  return Array.from(rgba.slice(offset, offset + 4));
}

describe('normalizeMapDirName / mapDirForAreaName', () => {
  it.each([
    ['Elwynn', 'elwynn'],
    ["Zul'Aman", 'zulaman'],
    ['Halls of Lightning', 'hallsoflightning'],
    ['The Eye of Eternity', 'theeyeofeternity'],
  ])('当区域名为 %s 时应归一化为 %s', (name, expected) => {
    expect(normalizeMapDirName(name)).toBe(expected);
  });

  it('当区域名为 Sunwell Plateau 时应映射到贴图目录 sunwell', () => {
    expect(mapDirForAreaName('Sunwell Plateau')).toBe('sunwell');
    expect(mapDirForAreaName('Elwynn')).toBe('elwynn');
  });
});

describe('parseWorldMapAreaRows', () => {
  it('当 DBC 含零界 / AreaID=0 / 重复区域行时应只保留有效 WMA 区域行', async () => {
    const dbc = await new InMemoryDbcSource({
      WorldMapArea: encodeWdbc([
        wmaRow(13, 0, 0, 'Kalimdor', SAMPLE_BOUNDS),
        wmaRow(1, 0, 37, 'Elwynn', SAMPLE_BOUNDS),
        wmaRow(2, 0, 1581, 'TheDeadmines'),
        wmaRow(3, 0, 37, 'ElwynnDuplicate', SAMPLE_BOUNDS),
        wmaRow(4, 0, 38, '  Westfall  ', SAMPLE_BOUNDS),
      ]),
    }).open(WORLD_MAP_AREA_LAYOUT);

    expect(parseWorldMapAreaRows(dbc)).toEqual([
      { areaId: 37, areaName: 'Elwynn' },
      { areaId: 38, areaName: 'Westfall' },
    ]);
  });
});

describe('parseWorldMapFileEntry', () => {
  it.each([
    ['Interface\\WorldMap\\Elwynn\\Elwynn1.blp', { dir: 'elwynn', fileName: 'elwynn1' }],
    ['interface/worldmap/Elwynn/Elwynn10.BLP', { dir: 'elwynn', fileName: 'elwynn10' }],
    ['Interface\\WorldMap\\Dalaran\\Dalaran1_1.blp', { dir: 'dalaran', fileName: 'dalaran1_1' }],
  ])('当 listfile 行 %s 是 WorldMap 贴图时应解析为 %o', (line, expected) => {
    expect(parseWorldMapFileEntry(line)).toEqual(expected);
  });

  it.each([
    ['DBFilesClient\\WorldMapArea.dbc'],
    ['Interface\\FrameXML\\WorldMapFrame.lua'],
    ['Interface\\WorldMap\\Elwynn\\nested\\Elwynn1.blp'],
    ['Interface\\WorldMap\\Elwynn\\Elwynn1.tga'],
    ['Interface\\WorldMap\\Elwynn\\'],
  ])('当 listfile 行 %s 不是 WorldMap 贴图时应返回 null', (line) => {
    expect(parseWorldMapFileEntry(line)).toBeNull();
  });
});

describe('planMapTextures', () => {
  const rows = [
    { areaId: 37, areaName: 'Elwynn' },
    { areaId: 4395, areaName: 'Dalaran' },
    { areaId: 3587, areaName: 'Sunwell Plateau' },
    { areaId: 1581, areaName: 'TheDeadmines' },
  ];
  const worldMapFiles = new Map<string, string[]>([
    ['elwynn', ['Elwynn3', 'Elwynn1', 'Elwynn10', 'Elwynn12', 'CrystalLake1', 'ElwynnHighlight']],
    ['dalaran', ['Dalaran2_1', 'Dalaran1_12', 'Dalaran1_1', 'Dalaran2_12', 'DalaranHighlight']],
    ['sunwell', tileFiles('Sunwell', [1, 2, 3])],
  ]);

  it('当区域有单层瓦片时应按瓦片号排序并忽略命名子区域叠加图', () => {
    const entries = planMapTextures(rows, worldMapFiles);
    const elwynn = entries.find((entry) => entry.areaId === 37);
    expect(elwynn).toEqual({
      areaId: 37,
      dir: 'elwynn',
      floor: 0,
      keys: ['37.png'],
      tiles: [
        { tile: 1, fileKey: 'interface/worldmap/elwynn/elwynn1.blp' },
        { tile: 3, fileKey: 'interface/worldmap/elwynn/elwynn3.blp' },
        { tile: 10, fileKey: 'interface/worldmap/elwynn/elwynn10.blp' },
        { tile: 12, fileKey: 'interface/worldmap/elwynn/elwynn12.blp' },
      ],
    });
  });

  it('当区域有多层瓦片时应逐层生成条目且最低层附带 <areaId>.png 别名', () => {
    const entries = planMapTextures(rows, worldMapFiles);
    const dalaran = entries.filter((entry) => entry.areaId === 4395);
    expect(dalaran).toEqual([
      {
        areaId: 4395,
        dir: 'dalaran',
        floor: 1,
        keys: ['4395-1.png', '4395.png'],
        tiles: [
          { tile: 1, fileKey: 'interface/worldmap/dalaran/dalaran1_1.blp' },
          { tile: 12, fileKey: 'interface/worldmap/dalaran/dalaran1_12.blp' },
        ],
      },
      {
        areaId: 4395,
        dir: 'dalaran',
        floor: 2,
        keys: ['4395-2.png'],
        tiles: [
          { tile: 1, fileKey: 'interface/worldmap/dalaran/dalaran2_1.blp' },
          { tile: 12, fileKey: 'interface/worldmap/dalaran/dalaran2_12.blp' },
        ],
      },
    ]);
  });

  it('当区域名经别名命中贴图目录时应生成条目', () => {
    const entries = planMapTextures(rows, worldMapFiles);
    const sunwell = entries.find((entry) => entry.areaId === 3587);
    expect(sunwell?.dir).toBe('sunwell');
    expect(sunwell?.keys).toEqual(['3587.png']);
    expect(sunwell?.tiles).toHaveLength(3);
  });

  it('当区域在 MPQ 中没有贴图目录时应跳过', () => {
    const entries = planMapTextures(rows, worldMapFiles);
    expect(entries.some((entry) => entry.areaId === 1581)).toBe(false);
  });

  it('当目录存在但没有与目录同名前导的瓦片时应跳过', () => {
    expect(planMapTextures(rows, new Map([['elwynn', ['crystallake1']]]))).toEqual([]);
  });
});

describe('composeMapTexture', () => {
  it('当提供 tile 1 / 5 / 12 时应按 4 列 × 3 行 row-major 拼为 1024×768 且缺失瓦片透明', () => {
    const tiles = new Map<number, DecodedBlp>([
      [1, solidTile(10, 20, 30)],
      [5, solidTile(40, 50, 60)],
      [12, solidTile(70, 80, 90)],
    ]);
    const composed = composeMapTexture(tiles);

    expect(composed.width).toBe(MAP_TEXTURE_WIDTH);
    expect(composed.height).toBe(MAP_TEXTURE_HEIGHT);
    expect(pixelAt(composed.rgba, 0, 0)).toEqual([10, 20, 30, 255]);
    expect(pixelAt(composed.rgba, 255, 255)).toEqual([10, 20, 30, 255]);
    expect(pixelAt(composed.rgba, 256, 0)).toEqual([0, 0, 0, 0]);
    expect(pixelAt(composed.rgba, 0, 256)).toEqual([40, 50, 60, 255]);
    expect(pixelAt(composed.rgba, 1023, 767)).toEqual([70, 80, 90, 255]);
  });

  it('当瓦片尺寸不是 256×256 或编号越界时应忽略该瓦片', () => {
    const wrong = solidTile(1, 2, 3);
    const composed = composeMapTexture(
      new Map<number, DecodedBlp>([
        [1, { width: 2, height: 2, rgba: new Uint8Array(16) }],
        [13, wrong],
        [0, wrong],
      ]),
    );
    expect(pixelAt(composed.rgba, 0, 0)).toEqual([0, 0, 0, 0]);
  });
});

describe('openMpqMapSource', () => {
  it('当多个归档都列出 WorldMap 文件时应合并 listfile 并按 last-wins 读取字节', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'wowdb-maps-mpq-'));
    tempDirs.push(dir);
    await mkdir(join(dir, 'zhCN'));
    const baseListfile = [
      'Interface\\WorldMap\\Elwynn\\Elwynn1.blp',
      'Interface\\WorldMap\\Elwynn\\CrystalLake1.blp',
    ].join('\r\n');
    const patchListfile = ['Interface\\WorldMap\\Elwynn\\Elwynn2.blp'].join('\r\n');
    await writeFile(
      join(dir, 'common.MPQ'),
      buildMpq([
        { name: '(listfile)', data: Buffer.from(baseListfile, 'latin1') },
        { name: 'Interface\\WorldMap\\Elwynn\\Elwynn1.blp', data: Buffer.from('base') },
        { name: 'Interface\\WorldMap\\Elwynn\\CrystalLake1.blp', data: Buffer.from('lake') },
      ]),
    );
    await writeFile(
      join(dir, 'zhCN', 'locale-zhCN.MPQ'),
      buildMpq([
        { name: '(listfile)', data: Buffer.from(patchListfile, 'latin1') },
        { name: 'Interface\\WorldMap\\Elwynn\\Elwynn1.blp', data: Buffer.from('patch') },
        { name: 'Interface\\WorldMap\\Elwynn\\Elwynn2.blp', data: Buffer.from('new') },
      ]),
    );

    const source = await openMpqMapSource(dir);
    try {
      expect(source.worldMapFiles.get('elwynn')).toEqual(['crystallake1', 'elwynn1', 'elwynn2']);
      const first = await source.readFile('interface/worldmap/elwynn/elwynn1.blp');
      expect(first?.toString('utf8')).toBe('patch');
      const second = await source.readFile('interface/worldmap/elwynn/elwynn2.blp');
      expect(second?.toString('utf8')).toBe('new');
      expect(await source.readFile('interface/worldmap/elwynn/missing.blp')).toBeNull();
    } finally {
      await source.close();
    }
  });
});
