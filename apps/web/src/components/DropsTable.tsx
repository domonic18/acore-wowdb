import type { NpcDrop } from '@acore-wowdb/shared';
import { formatPercent } from '@acore-wowdb/shared';

import { useLocale } from '../lib/i18n';
import { ItemLink } from './tooltip/ItemLink';

/** NPC / 物体 / 分解 / 包含于等掉落类子列表共用的表格（列契约同构，键名以 itemId 为准） */
export function DropsTable({ drops }: { readonly drops: readonly NpcDrop[] }) {
  const { t } = useLocale();
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
            <th className="py-2 pr-3">{t('common.col.item')}</th>
            <th className="py-2 pr-3 text-right">{t('common.col.level')}</th>
            <th className="py-2 pr-3 text-right">{t('common.col.chance')}</th>
            <th className="py-2 pr-3 text-right">{t('common.col.count')}</th>
            <th className="py-2 text-right">{t('common.col.lootMode')}</th>
          </tr>
        </thead>
        <tbody>
          {drops.map((drop) => (
            <tr key={drop.itemId} className="border-b border-[#1b1e23] last:border-b-0">
              <td className="py-2 pr-3">
                <ItemLink
                  id={drop.itemId}
                  nameZh={drop.nameZh}
                  quality={drop.quality}
                  icon={drop.icon}
                  showIcon
                />
                {drop.isQuestRequired && (
                  <span className="ml-2 rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[11px] text-[#a39f93]">
                    {t('common.questItem')}
                  </span>
                )}
              </td>
              <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">{drop.itemLevel}</td>
              <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">
                {formatPercent(drop.dropChance)}
              </td>
              <td className="py-2 pr-3 text-right font-mono text-[#a39f93]">
                {drop.minCount === drop.maxCount
                  ? drop.minCount
                  : `${drop.minCount} - ${drop.maxCount}`}
              </td>
              <td className="py-2 text-right font-mono text-[#a39f93]">
                {drop.lootMode > 1 ? drop.lootMode : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
