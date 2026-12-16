import type { NpcSpawn } from '@acore-wowdb/shared';
import { formatDuration } from '@acore-wowdb/shared';

import { useLocale } from '../lib/i18n';
import { ZoneLink } from './ZoneLink';

function formatCoordinate(value: number): string {
  return value.toFixed(1);
}

/** NPC / 物体刷新点共用的表格；区域列有区域名时渲染站内链接，否则退化为 #id */
export function SpawnsTable({ spawns }: { readonly spawns: readonly NpcSpawn[] }) {
  const { locale, t } = useLocale();
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
            <th className="py-2 pr-3">{t('common.col.map')}</th>
            <th className="py-2 pr-3">{t('common.col.zone')}</th>
            <th className="py-2 pr-3">{t('common.col.coords')}</th>
            <th className="py-2 pr-3">{t('common.col.respawn')}</th>
            <th className="py-2 text-right">{t('common.col.phase')}</th>
          </tr>
        </thead>
        <tbody>
          {spawns.map((spawn) => (
            <tr key={spawn.id} className="border-b border-[#1b1e23] last:border-b-0">
              <td className="py-2 pr-3 font-mono text-[#e6e1d3]">#{spawn.mapId}</td>
              <td className="py-2 pr-3 font-mono text-[#a39f93]">
                {spawn.zoneId !== null && (spawn.zoneNameZh !== '' || spawn.zoneNameEn !== '') ? (
                  <ZoneLink
                    id={spawn.zoneId}
                    nameZh={spawn.zoneNameZh}
                    nameEn={spawn.zoneNameEn}
                    className="font-mono"
                  />
                ) : spawn.zoneId !== null ? (
                  `#${spawn.zoneId}`
                ) : (
                  '—'
                )}
              </td>
              <td className="py-2 pr-3 font-mono text-[#a39f93]">
                {formatCoordinate(spawn.worldX)}, {formatCoordinate(spawn.worldY)},{' '}
                {formatCoordinate(spawn.worldZ)}
              </td>
              <td className="py-2 pr-3 text-[#a39f93]">
                {spawn.respawnSec !== null ? formatDuration(spawn.respawnSec * 1000, locale) : '—'}
              </td>
              <td className="py-2 text-right font-mono text-[#a39f93]">{spawn.phaseMask}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
