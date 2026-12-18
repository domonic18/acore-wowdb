import { getItemSpellTriggerName, type ItemSpells } from '@acore-wowdb/shared';

import { SpellLink } from '../../../components/tooltip/SpellLink';
import { Badge } from '../../../components/ui/Badge';
import { SubHead } from '../../../components/ui/Detail';
import { Section } from '../../../components/ui/Section';
import { useLocale } from '../../../lib/i18n';

export function ItemSpellsSection({ spells }: { readonly spells: ItemSpells }) {
  const { locale, t } = useLocale();
  if (spells.casts.length === 0 && spells.teaches.length === 0) return null;
  return (
    <Section title={t('items.detail.spells')}>
      <div className="space-y-4">
        {spells.casts.length > 0 && (
          <div>
            <SubHead>{t('items.spells.casts')}</SubHead>
            <ul className="flex flex-col gap-1.5 text-sm">
              {spells.casts.map((entry, idx) => (
                <li
                  key={`${entry.trigger}-${entry.spell?.id ?? 0}-${idx}`}
                  className="flex flex-wrap items-center gap-2"
                >
                  {entry.spell !== null ? (
                    <SpellLink
                      id={entry.spell.id}
                      nameZh={entry.spell.nameZh}
                      nameEn={entry.spell.nameEn}
                      rankZh={entry.spell.rankZh}
                      schoolMask={entry.spell.schoolMask}
                      icon={entry.spell.icon}
                      showIcon
                    />
                  ) : (
                    <span className="font-mono text-xs text-ink-muted">—</span>
                  )}
                  <span className="text-xs text-ink-muted">{t('items.spells.trigger')}</span>
                  <Badge>
                    {getItemSpellTriggerName(entry.trigger, locale) || `#${entry.trigger}`}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
        {spells.teaches.length > 0 && (
          <div>
            <SubHead>{t('items.spells.teaches')}</SubHead>
            <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
              {spells.teaches.map((spell) => (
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
        )}
      </div>
    </Section>
  );
}
