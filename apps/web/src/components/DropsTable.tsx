import type { NpcDrop } from '@acore-wowdb/shared';
import { formatPercent } from '@acore-wowdb/shared';

import { useLocale } from '../lib/i18n';
import { ItemLink } from './tooltip/ItemLink';
import { Badge } from './ui/Badge';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from './ui/Table';

/** NPC / 物体 / 分解 / 包含于等掉落类子列表共用的表格（列契约同构，键名以 itemId 为准） */
export function DropsTable({ drops }: { readonly drops: readonly NpcDrop[] }) {
  const { t } = useLocale();
  return (
    <DataTable
      wrapperClassName="rounded-md shadow-none"
      columns={[
        { label: t('common.col.item') },
        { label: t('common.col.level'), align: 'right' },
        { label: t('common.col.chance'), align: 'right' },
        { label: t('common.col.count'), align: 'right' },
        { label: t('common.col.lootMode'), align: 'right' },
      ]}
    >
      {drops.map((drop) => (
        <tr key={drop.itemId} className={TR_CLASS}>
          <td className={TD_NAME_CLASS}>
            <ItemLink
              id={drop.itemId}
              nameZh={drop.nameZh}
              quality={drop.quality}
              icon={drop.icon}
              showIcon
            />
            {drop.isQuestRequired && <Badge className="ml-2">{t('common.questItem')}</Badge>}
          </td>
          <td className={`${TD_CLASS} text-right font-mono text-gold`}>{drop.itemLevel}</td>
          <td className={`${TD_CLASS} text-right font-mono text-gold`}>
            {formatPercent(drop.dropChance)}
          </td>
          <td className={`${TD_CLASS} text-right font-mono`}>
            {drop.minCount === drop.maxCount
              ? drop.minCount
              : `${drop.minCount} - ${drop.maxCount}`}
          </td>
          <td className={`${TD_CLASS} text-right font-mono`}>
            {drop.lootMode > 1 ? drop.lootMode : '—'}
          </td>
        </tr>
      ))}
    </DataTable>
  );
}
