import type { NpcSpawn } from '@acore-wowdb/shared';
import { formatDuration } from '@acore-wowdb/shared';

import { useLocale } from '../lib/i18n';
import { ZoneLink } from './ZoneLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from './ui/Table';

function formatCoordinate(value: number): string {
  return value.toFixed(1);
}

/** NPC / 物体刷新点共用的表格；区域列有区域名时渲染站内链接，否则退化为 #id */
export function SpawnsTable({ spawns }: { readonly spawns: readonly NpcSpawn[] }) {
  const { locale, t } = useLocale();
  return (
    <DataTable
      wrapperClassName="rounded-md shadow-none"
      columns={[
        { label: t('common.col.map') },
        { label: t('common.col.zone') },
        { label: t('common.col.coords') },
        { label: t('common.col.respawn') },
        { label: t('common.col.phase'), align: 'right' },
      ]}
    >
      {spawns.map((spawn) => (
        <tr key={spawn.id} className={TR_CLASS}>
          <td className={`${TD_NAME_CLASS} font-mono`}>#{spawn.mapId}</td>
          <td className={`${TD_CLASS} font-mono`}>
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
          <td className={`${TD_CLASS} font-mono`}>
            {formatCoordinate(spawn.worldX)}, {formatCoordinate(spawn.worldY)},{' '}
            {formatCoordinate(spawn.worldZ)}
          </td>
          <td className={TD_CLASS}>
            {spawn.respawnSec !== null ? formatDuration(spawn.respawnSec * 1000, locale) : '—'}
          </td>
          <td className={`${TD_CLASS} text-right font-mono`}>{spawn.phaseMask}</td>
        </tr>
      ))}
    </DataTable>
  );
}
