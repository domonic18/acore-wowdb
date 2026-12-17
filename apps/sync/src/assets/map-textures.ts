import type { DecodedBlp } from '@acore-wowdb/shared';
import { decodeBlp } from '@acore-wowdb/shared';

import type { OpenedDbc } from '../extractors/dbc/dbc-source.js';
import { WORLD_MAP_AREA_FIELDS } from '../extractors/dbc/layouts.js';
import { listMpqArchives } from './mpq-archives.js';
import { MpqArchive } from './mpq.js';

/**
 * 世界地图贴图规划：WorldMapArea.dbc 的 AreaName 归一化后对应 MPQ 的
 * `Interface\WorldMap\<Dir>\<Dir><tile>.blp`（单层）或 `<Dir><floor>_<tile>.blp`（多层），
 * 12 块 256×256 瓦片按 4 列 × 3 行 row-major 拼为 1024×768 贴图。
 */

export const MAP_TILE_SIZE = 256;
export const MAP_TEXTURE_COLS = 4;
export const MAP_TEXTURE_ROWS = 3;
export const MAP_TILE_COUNT = MAP_TEXTURE_COLS * MAP_TEXTURE_ROWS;
export const MAP_TEXTURE_WIDTH = MAP_TILE_SIZE * MAP_TEXTURE_COLS;
export const MAP_TEXTURE_HEIGHT = MAP_TILE_SIZE * MAP_TEXTURE_ROWS;

/** 3.3.5a 实测仅此一处 WMA 短名与贴图目录名不一致（Sunwell Plateau → Sunwell） */
const WORLD_MAP_DIR_ALIASES: Readonly<Record<string, string>> = {
  sunwellplateau: 'sunwell',
};

export function normalizeMapDirName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function mapDirForAreaName(areaName: string): string {
  const normalized = normalizeMapDirName(areaName);
  return WORLD_MAP_DIR_ALIASES[normalized] ?? normalized;
}

export interface WorldMapAreaRow {
  readonly areaId: number;
  readonly areaName: string;
}

/** WorldMapArea.dbc 中四界非零且 AreaID 非 0 的行（零界行与 AreaID=0 的洲级占位行无区域贴图） */
export function parseWorldMapAreaRows(dbc: OpenedDbc): WorldMapAreaRow[] {
  const { table } = dbc;
  const rows: WorldMapAreaRow[] = [];
  const seen = new Set<number>();
  for (let row = 0; row < table.rowCount; row++) {
    const loc0 = table.float(row, WORLD_MAP_AREA_FIELDS.LOC0);
    const loc1 = table.float(row, WORLD_MAP_AREA_FIELDS.LOC1);
    const loc2 = table.float(row, WORLD_MAP_AREA_FIELDS.LOC2);
    const loc3 = table.float(row, WORLD_MAP_AREA_FIELDS.LOC3);
    if (loc0 === 0 && loc1 === 0 && loc2 === 0 && loc3 === 0) continue;
    const areaId = table.uint32(row, WORLD_MAP_AREA_FIELDS.AREA_ID);
    const areaName = table.string(row, WORLD_MAP_AREA_FIELDS.AREA_NAME).trim();
    if (areaId === 0 || areaName === '' || seen.has(areaId)) continue;
    seen.add(areaId);
    rows.push({ areaId, areaName });
  }
  return rows;
}

const WORLD_MAP_ENTRY = /^Interface[\\/]WorldMap[\\/]([^\\/]+)[\\/]([^\\/]+)\.blp$/i;

export interface WorldMapFileEntry {
  /** 小写目录名 */
  readonly dir: string;
  /** 小写文件名（不含 .blp） */
  readonly fileName: string;
}

export function parseWorldMapFileEntry(line: string): WorldMapFileEntry | null {
  const match = WORLD_MAP_ENTRY.exec(line.trim());
  if (!match) return null;
  return { dir: match[1]!.toLowerCase(), fileName: match[2]!.toLowerCase() };
}

export interface WorldMapTileFile {
  readonly tile: number;
  /** 小写 `/` 路径键（含扩展名） */
  readonly fileKey: string;
}

export interface MapTexturePlanEntry {
  readonly areaId: number;
  /** 小写贴图目录名 */
  readonly dir: string;
  /** 0 = 单层；多层从 1 起 */
  readonly floor: number;
  /** 该层的输出对象键后缀（主键在前；多层贴图最低层另有 `<areaId>.png` 别名） */
  readonly keys: readonly string[];
  /** tile 1..12 中实际存在的瓦片（缺块留空透明） */
  readonly tiles: readonly WorldMapTileFile[];
}

function tileFileKeys(dir: string, byTile: ReadonlyMap<number, string>): WorldMapTileFile[] {
  return [...byTile.entries()]
    .sort(([a], [b]) => a - b)
    .map(([tile, fileName]) => ({ tile, fileKey: `interface/worldmap/${dir}/${fileName}.blp` }));
}

const SINGLE_TILE = /^([1-9]|1[0-2])$/;
const FLOORED_TILE = /^([1-9]\d*)_([1-9]|1[0-2])$/;

/**
 * 按 WMA 行与 MPQ WorldMap 文件索引（目录 → 小写文件名列表）规划贴图：
 * 目录或瓦片全部缺失的区域直接跳过（经典副本多数无地图贴图）；文件名前导与目录同名。
 */
export function planMapTextures(
  rows: readonly WorldMapAreaRow[],
  worldMapFiles: ReadonlyMap<string, readonly string[]>,
): MapTexturePlanEntry[] {
  const entries: MapTexturePlanEntry[] = [];
  for (const row of rows) {
    const dir = mapDirForAreaName(row.areaName);
    const files = worldMapFiles.get(dir);
    if (!files || files.length === 0) continue;
    const prefix = dir;
    const single = new Map<number, string>();
    const floored = new Map<number, Map<number, string>>();
    for (const raw of files) {
      const fileName = raw.toLowerCase();
      // 目录内还有命名子区域叠加图（如 CrystalLake1 / ElwynnHighlight），只认与目录同名前导的瓦片
      if (!fileName.startsWith(prefix)) continue;
      const rest = fileName.slice(prefix.length);
      const singleMatch = SINGLE_TILE.exec(rest);
      if (singleMatch) {
        single.set(Number(singleMatch[1]), fileName);
        continue;
      }
      const floorMatch = FLOORED_TILE.exec(rest);
      if (floorMatch) {
        const floor = Number(floorMatch[1]);
        const tile = Number(floorMatch[2]);
        let byTile = floored.get(floor);
        if (!byTile) {
          byTile = new Map();
          floored.set(floor, byTile);
        }
        byTile.set(tile, fileName);
      }
    }
    if (floored.size > 0) {
      const floors = [...floored.keys()].sort((a, b) => a - b);
      const lowest = floors[0]!;
      for (const floor of floors) {
        const primary = `${row.areaId}-${floor}.png`;
        entries.push({
          areaId: row.areaId,
          dir,
          floor,
          keys: floor === lowest ? [primary, `${row.areaId}.png`] : [primary],
          tiles: tileFileKeys(dir, floored.get(floor)!),
        });
      }
    } else if (single.size > 0) {
      entries.push({
        areaId: row.areaId,
        dir,
        floor: 0,
        keys: [`${row.areaId}.png`],
        tiles: tileFileKeys(dir, single),
      });
    }
  }
  return entries;
}

export interface ComposedMapTexture {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array<ArrayBuffer>;
}

/** 4 列 × 3 行 row-major 拼图（tile 1 在左上）；非 256×256 瓦片忽略，缺失瓦片保持透明 */
export function composeMapTexture(tiles: ReadonlyMap<number, DecodedBlp>): ComposedMapTexture {
  const rgba = new Uint8Array(MAP_TEXTURE_WIDTH * MAP_TEXTURE_HEIGHT * 4);
  for (const [tile, decoded] of tiles) {
    if (!Number.isInteger(tile) || tile < 1 || tile > MAP_TILE_COUNT) continue;
    if (decoded.width !== MAP_TILE_SIZE || decoded.height !== MAP_TILE_SIZE) continue;
    const col = (tile - 1) % MAP_TEXTURE_COLS;
    const row = Math.floor((tile - 1) / MAP_TEXTURE_COLS);
    const destX = col * MAP_TILE_SIZE;
    const destY = row * MAP_TILE_SIZE;
    for (let y = 0; y < MAP_TILE_SIZE; y++) {
      const srcStart = y * MAP_TILE_SIZE * 4;
      const destStart = ((destY + y) * MAP_TEXTURE_WIDTH + destX) * 4;
      rgba.set(decoded.rgba.subarray(srcStart, srcStart + MAP_TILE_SIZE * 4), destStart);
    }
  }
  return { width: MAP_TEXTURE_WIDTH, height: MAP_TEXTURE_HEIGHT, rgba };
}

export interface MapTextureFileSource {
  /** 小写目录名 → 该目录下小写文件名列表（不含 .blp） */
  readonly worldMapFiles: ReadonlyMap<string, readonly string[]>;
  /** 读取原始字节（小写 `/` 路径键）；归档中不存在或编码不支持返回 null */
  readFile(key: string): Promise<Buffer | null>;
  close(): Promise<void>;
}

export async function openMpqMapSource(mpqDir: string): Promise<MapTextureFileSource> {
  const paths = await listMpqArchives(mpqDir);
  if (paths.length === 0) throw new Error(`MPQ 目录中没有可用的归档：${mpqDir}`);
  const archives: MpqArchive[] = [];
  try {
    for (const path of paths) archives.push(await MpqArchive.open(path));
  } catch (error) {
    await Promise.all(archives.map((archive) => archive.close().catch(() => undefined)));
    throw error;
  }
  // last-wins：后加载的归档优先
  const ordered = [...archives].reverse();
  const fileSets = new Map<string, Set<string>>();
  for (const archive of ordered) {
    const listfile = await archive.readFile('(listfile)');
    if (!listfile) continue;
    for (const line of listfile.toString('latin1').split(/\r?\n/)) {
      const entry = parseWorldMapFileEntry(line);
      if (!entry) continue;
      let set = fileSets.get(entry.dir);
      if (!set) {
        set = new Set();
        fileSets.set(entry.dir, set);
      }
      set.add(entry.fileName);
    }
  }
  const worldMapFiles = new Map<string, string[]>();
  for (const [dir, set] of fileSets) worldMapFiles.set(dir, [...set].sort());
  return {
    worldMapFiles,
    async readFile(key: string) {
      for (const archive of ordered) {
        const data = await archive.readFile(key);
        if (data) return data;
      }
      return null;
    },
    async close() {
      await Promise.all(archives.map((archive) => archive.close().catch(() => undefined)));
    },
  };
}

/** 解码单块瓦片；解码失败或尺寸不是 256×256 返回 null */
export function decodeMapTile(data: Buffer): DecodedBlp | null {
  const decoded = decodeBlp(data);
  if (!decoded) return null;
  if (decoded.width !== MAP_TILE_SIZE || decoded.height !== MAP_TILE_SIZE) return null;
  return decoded;
}
