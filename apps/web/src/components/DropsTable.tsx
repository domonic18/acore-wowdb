import { formatPercent } from '@acore-wowdb/shared';

import { type MessageKey, useLocale } from '../lib/i18n';
import { ItemLink } from './tooltip/ItemLink';
import { Badge } from './ui/Badge';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from './ui/Table';

/** 掉落 / 包含于 / 分解产物行的公共字段（NpcDrop 与 ItemContainedIn 均可直接传入） */
export interface DropsTableRow {
  readonly itemId: number;
  readonly nameZh: string;
  readonly nameEn?: string;
  readonly icon: string;
  readonly quality: number;
  readonly itemLevel: number;
  readonly dropChance: number;
  readonly minCount: number;
  readonly maxCount: number;
  readonly lootMode?: number;
  readonly isQuestRequired?: boolean;
}

export interface DropsTableProps {
  readonly drops: readonly DropsTableRow[];
  /** 包含于 / 分解产物没有掉落分组列 */
  readonly hideLootMode?: boolean;
  readonly nameLabelKey?: MessageKey;
  readonly chanceLabelKey?: MessageKey;
}

/** NPC / 物体 / 分解 / 包含于等掉落类子列表共用的表格（列契约同构，键名以 itemId 为准） */
export function DropsTable({
  drops,
  hideLootMode = false,
  nameLabelKey = 'common.col.item',
  chanceLabelKey = 'common.col.chance',
}: DropsTableProps) {
  const { t } = useLocale();
  return (
    <DataTable
      wrapperClassName="rounded-md shadow-none"
      columns={[
        { label: t(nameLabelKey) },
        { label: t('common.col.level'), align: 'right' },
        { label: t(chanceLabelKey), align: 'right' },
        { label: t('common.col.count'), align: 'right' },
        ...(hideLootMode ? [] : [{ label: t('common.col.lootMode'), align: 'right' as const }]),
      ]}
    >
      {drops.map((drop) => (
        <tr key={drop.itemId} className={TR_CLASS}>
          <td className={TD_NAME_CLASS}>
            <ItemLink
              id={drop.itemId}
              nameZh={drop.nameZh}
              nameEn={drop.nameEn}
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
          {!hideLootMode && (
            <td className={`${TD_CLASS} text-right font-mono`}>
              {drop.lootMode !== undefined && drop.lootMode > 1 ? drop.lootMode : '—'}
            </td>
          )}
        </tr>
      ))}
    </DataTable>
  );
}
