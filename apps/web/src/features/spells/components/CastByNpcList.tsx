import { formatLevelRange, type SpellNpcRef } from '@acore-wowdb/shared';

import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SubHead } from '../../../components/ui/Detail';
import { useLocale } from '../../../lib/i18n';

export function CastByNpcList({ npcs }: { readonly npcs: readonly SpellNpcRef[] }) {
  const { t } = useLocale();
  if (npcs.length === 0) return null;
  return (
    <div>
      <SubHead>{t('spells.related.castByNpcs')}</SubHead>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {npcs.map((npc) => (
          <li key={npc.id} className="flex flex-wrap items-center gap-1.5">
            <NpcLink id={npc.id} nameZh={npc.nameZh} nameEn={npc.nameEn} rankType={npc.rankType} />
            {npc.subNameZh !== '' && (
              <span className="text-xs text-gold">&lt;{npc.subNameZh}&gt;</span>
            )}
            <span className="font-mono text-xs text-ink-muted">
              {formatLevelRange(npc.minLevel, npc.maxLevel)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
