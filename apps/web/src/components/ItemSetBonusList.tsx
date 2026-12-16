import type { ItemSetBonus } from '@acore-wowdb/shared';

import { useLocale } from '../lib/i18n';
import { SpellLink } from './tooltip/SpellLink';

/** 套装加成列表：阈值 + 加成法术链接 + 已解析描述；套装详情与物品详情「所属套装」区共用 */
export function ItemSetBonusList({ bonuses }: { readonly bonuses: readonly ItemSetBonus[] }) {
  const { t } = useLocale();
  return (
    <ul className="space-y-2 text-sm">
      {bonuses.map((bonus) => (
        <li
          key={`${bonus.threshold}-${bonus.spellId}`}
          className="flex flex-wrap items-baseline gap-x-3 gap-y-1"
        >
          <span className="font-mono text-xs text-[#ffd100]">
            {t('dicts.itemSets.detail.bonusThreshold', { count: bonus.threshold })}
          </span>
          {bonus.spellNameZh !== '' ? (
            <SpellLink
              id={bonus.spellId}
              nameZh={bonus.spellNameZh}
              nameEn={bonus.spellNameEn}
              icon={bonus.spellIcon}
              showIcon
            />
          ) : (
            <span className="font-mono text-xs text-[#7d7a70]">#{bonus.spellId}</span>
          )}
          {bonus.spellDescriptionZh !== '' && (
            <span className="text-xs text-[#a39f93]">{bonus.spellDescriptionZh}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
