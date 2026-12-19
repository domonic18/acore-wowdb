import type { SpellRef } from '@acore-wowdb/shared';

import { SpellLink } from '../../../components/tooltip/SpellLink';
import { SubHead } from '../../../components/ui/Detail';
import { type MessageKey, useLocale } from '../../../lib/i18n';

export function SpellRefList({
  labelKey,
  spells,
}: {
  readonly labelKey: MessageKey;
  readonly spells: readonly SpellRef[];
}) {
  const { t } = useLocale();
  if (spells.length === 0) return null;
  return (
    <div>
      <SubHead>{t(labelKey)}</SubHead>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {spells.map((spell) => (
          <li key={spell.id}>
            <SpellLink
              id={spell.id}
              nameZh={spell.nameZh}
              nameEn={spell.nameEn}
              rankZh={spell.rankZh}
              schoolMask={spell.schoolMask}
              icon={spell.icon}
              showIcon
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
