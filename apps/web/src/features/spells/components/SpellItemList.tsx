import { getItemSpellTriggerName, type SpellItemRef } from '@acore-wowdb/shared';

import { ItemLink } from '../../../components/tooltip/ItemLink';
import { Badge } from '../../../components/ui/Badge';
import { SubHead } from '../../../components/ui/Detail';
import { type MessageKey, useLocale } from '../../../lib/i18n';

export function SpellItemList({
  labelKey,
  items,
}: {
  readonly labelKey: MessageKey;
  readonly items: readonly SpellItemRef[];
}) {
  const { locale, t } = useLocale();
  if (items.length === 0) return null;
  return (
    <div>
      <SubHead>{t(labelKey)}</SubHead>
      <ul className="flex flex-col gap-1.5 text-sm">
        {items.map((item, idx) => {
          const triggerName = getItemSpellTriggerName(item.trigger, locale);
          return (
            <li
              key={`${item.id}-${item.trigger}-${idx}`}
              className="flex flex-wrap items-center gap-2"
            >
              <ItemLink
                id={item.id}
                nameZh={item.nameZh}
                nameEn={item.nameEn}
                quality={item.quality}
                icon={item.icon}
                showIcon
              />
              {triggerName !== '' && <Badge>{triggerName}</Badge>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
