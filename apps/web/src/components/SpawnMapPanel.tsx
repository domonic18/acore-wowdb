import type { Locale, NpcSpawn } from '@acore-wowdb/shared';
import { useState } from 'react';

import { useLocale } from '../lib/i18n';
import { Button } from './ui/Button';
import { ZoneMap, type MapPin, type MapPinTone } from './ZoneMap';

type SpawnWithArea = NpcSpawn & {
  readonly zoneId: number;
  readonly areaX: number;
  readonly areaY: number;
};

interface ZoneGroup {
  readonly zoneId: number;
  readonly zoneNameZh: string;
  readonly zoneNameEn: string;
  floorCount: number;
  readonly spawns: SpawnWithArea[];
}

function hasArea(spawn: NpcSpawn): spawn is SpawnWithArea {
  return (
    typeof spawn.zoneId === 'number' &&
    typeof spawn.areaX === 'number' &&
    typeof spawn.areaY === 'number'
  );
}

function zoneLabel(group: ZoneGroup, locale: Locale): string {
  const primary = locale === 'en-US' ? group.zoneNameEn : group.zoneNameZh;
  const secondary = locale === 'en-US' ? group.zoneNameZh : group.zoneNameEn;
  return primary || secondary || `#${group.zoneId}`;
}

/** NPC / 物体详情「刷新点」区的地图面板：按区域分组（多区域可切换）+ 楼层切换，只展示带百分比投影的刷新点 */
export function SpawnMapPanel({
  spawns,
  tone = 'npc',
}: {
  readonly spawns: readonly NpcSpawn[];
  readonly tone?: Extract<MapPinTone, 'npc' | 'object'>;
}) {
  const { locale, t } = useLocale();
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [selectedPin, setSelectedPin] = useState<number | null>(null);

  const byZone = new Map<number, ZoneGroup>();
  for (const spawn of spawns) {
    if (!hasArea(spawn)) continue;
    let group = byZone.get(spawn.zoneId);
    if (group === undefined) {
      group = {
        zoneId: spawn.zoneId,
        zoneNameZh: spawn.zoneNameZh,
        zoneNameEn: spawn.zoneNameEn,
        floorCount: 0,
        spawns: [],
      };
      byZone.set(spawn.zoneId, group);
    }
    group.floorCount = Math.max(group.floorCount, spawn.floor);
    group.spawns.push(spawn);
  }
  const groups = [...byZone.values()].sort(
    (a, b) => b.spawns.length - a.spawns.length || a.zoneId - b.zoneId,
  );
  if (groups.length === 0) return null;

  const active = groups.find((group) => group.zoneId === selectedZoneId) ?? groups[0];
  if (active === undefined) return null;
  const pins: MapPin[] = active.spawns.map((spawn, index) => ({
    xPct: spawn.areaX,
    yPct: spawn.areaY,
    floor: spawn.floor,
    label: t('map.spawnPin', { index: index + 1 }),
    tone,
  }));

  return (
    <div className="space-y-3">
      {groups.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {groups.map((group) => (
            <Button
              key={group.zoneId}
              variant="secondary"
              aria-pressed={group.zoneId === active.zoneId}
              onClick={() => {
                setSelectedZoneId(group.zoneId);
                setSelectedPin(null);
              }}
            >
              {zoneLabel(group, locale)} ({group.spawns.length})
            </Button>
          ))}
        </div>
      )}
      <ZoneMap
        key={active.zoneId}
        zoneId={active.zoneId}
        floorCount={active.floorCount}
        pins={pins}
        selectedPin={selectedPin}
        onSelectPin={setSelectedPin}
      />
    </div>
  );
}
