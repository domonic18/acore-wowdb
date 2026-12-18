import type { SearchIndexTable, ZonesTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  getZoneTypeName,
  zoneDetailJsonSchema,
  type ZoneDisabled,
  type ZoneDisabledSource,
} from '@acore-wowdb/shared';

import type { DisableTables } from '../extractors/disable.extractor.js';
import type { ZoneTables } from '../extractors/zone.extractor.js';
import type { ZoneLevelRange } from '../parsers/zone-levels.js';
import type { AreaNode } from '../parsers/zone-projection.js';

export type ZoneRecord = ZonesTable;
export type ZoneSearchIndexRecord = SearchIndexTable;

/** Map.dbc InstanceType → zone_type（越界按大陆处理） */
const INSTANCE_ZONE_TYPES: readonly ZonesTable['zone_type'][] = [
  'outdoor',
  'dungeon',
  'raid',
  'battleground',
  'arena',
];

const MAX_PARENT_DEPTH = 16;

/** 测试 / 废弃区域（zhCN 名以 Unused 开头），列表与联想默认隐藏 */
const PLACEHOLDER_NAME = /^\s*unused/i;

/** 位掩码 → 难度序号列表（从 1 起升序）；0 → 空数组 */
function difficultyBitsToModes(flags: number): number[] {
  const modes: number[] = [];
  for (let bit = 0; bit < 32; bit++) {
    if ((flags >>> bit) & 1) modes.push(bit + 1);
  }
  return modes;
}

/**
 * 区域的运营禁用信息：核心 disables 的 MAP 行按所属地图命中（flags 为难度位掩码），
 * mod-keep-out 按模块口径 `mapId = 区域所属地图 AND zoneID = 区域 ID` 命中（任一列为 NULL 的行模块 SQL 永不匹配）。
 */
export function resolveZoneDisabled(
  areaId: number,
  mapId: number,
  disables: DisableTables,
): ZoneDisabled | null {
  const sources: ZoneDisabledSource[] = [];
  const comments: string[] = [];
  let modes: number[] = [];

  const mapDisable = disables.disabledMaps.get(mapId);
  if (mapDisable) {
    sources.push('disables');
    modes = difficultyBitsToModes(mapDisable.flags);
    if (mapDisable.comment) comments.push(mapDisable.comment);
  }

  const keepOutComments = new Set<string>();
  for (const row of disables.keepOutZones) {
    if (row.mapId === null || row.zoneId === null) continue;
    if (row.mapId !== mapId || row.zoneId !== areaId) continue;
    if (row.comment) keepOutComments.add(row.comment);
  }
  if (keepOutComments.size > 0) {
    sources.push('keepout');
    comments.push(...keepOutComments);
  }

  if (sources.length === 0) return null;
  return { sources, modes, comment: comments.join(' / ') };
}

export interface BuildZoneRecordsResult {
  readonly records: ZoneRecord[];
  /** 每个区域一行（含子区域与占位区域），占位区域带 cu_flags 排除标记 */
  readonly searchIndex: ZoneSearchIndexRecord[];
}

/**
 * 把 AreaTable / Map 解析结果组装为 wowdb_zones 行与检索行：全部区域（含子区域）各一行，
 * 等级区间由刷新点所在区域沿 ParentAreaID 向上汇总（父区域覆盖全部子区域的生物等级）。
 * 运营禁用（disables / keep-out）只标注不隐藏：列表保留并打「未开放」，详情横幅说明来源与难度。
 * 纯函数：零数据库 / 零文件 I/O。
 */
export function buildZoneRecords(
  tables: ZoneTables,
  levelRanges: ReadonlyMap<number, ZoneLevelRange>,
  disables: DisableTables,
): BuildZoneRecordsResult {
  const areaById = tables.projection.areaById;
  const mergedRanges = new Map<number, ZoneLevelRange>();

  for (const [zoneId, range] of levelRanges) {
    let node: AreaNode | null = areaById.get(zoneId) ?? null;
    for (let depth = 0; node && depth < MAX_PARENT_DEPTH; depth++) {
      const known = mergedRanges.get(node.id);
      mergedRanges.set(
        node.id,
        known
          ? {
              minLevel: Math.min(known.minLevel, range.minLevel),
              maxLevel: Math.max(known.maxLevel, range.maxLevel),
            }
          : range,
      );
      if (node.parentAreaId === 0) break;
      node = areaById.get(node.parentAreaId) ?? null;
    }
  }

  const records: ZoneRecord[] = [];
  const searchIndex: ZoneSearchIndexRecord[] = [];

  for (const area of tables.areas) {
    const map = tables.maps.get(area.mapId);
    const zoneType = INSTANCE_ZONE_TYPES[map?.instanceType ?? 0] ?? 'outdoor';
    const hasMapTexture = tables.projection.wmaByArea.has(area.id);
    const bounds = tables.projection.wmaByArea.get(area.id);
    const floorBounds = (tables.projection.floorsByMap.get(area.mapId) ?? [])
      .filter((entry) => entry.floor >= 1)
      .map((entry) => ({
        floor: entry.floor,
        xMin: entry.xMin,
        xMax: entry.xMax,
        yMin: entry.yMin,
        yMax: entry.yMax,
      }));
    const range = mergedRanges.get(area.id);
    const excluded = PLACEHOLDER_NAME.test(area.nameZh);
    const disabled = resolveZoneDisabled(area.id, area.mapId, disables);

    records.push({
      id: area.id,
      map_id: area.mapId,
      parent_zone_id: area.parentAreaId > 0 ? area.parentAreaId : null,
      name_zh: area.nameZh || `区域 #${area.id}`,
      name_en: tables.nameEnByArea.get(area.id) ?? '',
      zone_type: zoneType,
      continent_id: zoneType === 'outdoor' ? area.mapId : null,
      min_level: range?.minLevel ?? 0,
      max_level: range?.maxLevel ?? 0,
      floor_count: tables.floorCountByMap.get(area.mapId) ?? 1,
      expansion: map?.expansion ?? 0,
      disabled: disabled !== null,
      detail_json: zoneDetailJsonSchema.parse({
        areaBit: area.areaBit,
        explorationLevel: area.explorationLevel,
        areaLevel: area.areaLevel,
        factionGroupMask: area.factionGroupMask,
        flags: area.flags,
        ambienceId: area.ambienceId,
        zoneMusic: area.zoneMusic,
        introSound: area.introSound,
        minElevation: area.minElevation,
        mapNameZh: map?.mapNameZh ?? '',
        mapDirectory: map?.directory ?? '',
        entranceMap: map && map.entranceMap >= 0 ? map.entranceMap : null,
        entranceX: map && map.entranceMap >= 0 ? map.entranceX : null,
        entranceY: map && map.entranceMap >= 0 ? map.entranceY : null,
        maxPlayers: map?.maxPlayers ?? 0,
        hasMapTexture,
        worldMapAreaIds: [...(tables.wmaIdsByArea.get(area.id) ?? [])].sort((a, b) => a - b),
        bounds: bounds
          ? { xMin: bounds.xMin, xMax: bounds.xMax, yMin: bounds.yMin, yMax: bounds.yMax }
          : null,
        floorBounds,
        disabled,
      }),
    });

    // 搜索排序实用度分：顶级区域与有地图贴图的区域排前；占位区域置 0 并从联想中排除。
    // 区域无品质与装等概念，quality 恒为 -1、item_level / req_level 恒为 0。
    searchIndex.push({
      entity_type: 'zone',
      entity_id: area.id,
      name_zh: area.nameZh || `区域 #${area.id}`,
      name_en: tables.nameEnByArea.get(area.id) ?? '',
      sub_text_zh: getZoneTypeName(zoneType, 'zh-CN').slice(0, 255),
      icon: '',
      quality: -1,
      item_level: 0,
      req_level: 0,
      cu_flags: excluded ? CU_FLAGS.EXCLUDE_FOR_LISTVIEW : 0,
      popularity: excluded ? 0 : (area.parentAreaId === 0 ? 100 : 0) + (hasMapTexture ? 50 : 0),
    });
  }

  records.sort((a, b) => a.id - b.id);
  searchIndex.sort((a, b) => a.entity_id - b.entity_id);
  return { records, searchIndex };
}
