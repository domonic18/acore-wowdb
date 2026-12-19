import { getSpellAuraName, getSpellEffectName, type SpellEffect } from '@acore-wowdb/shared';

import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { useLocale } from '../../../lib/i18n';

function formatEffectNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

export function EffectCard({ effect }: { readonly effect: SpellEffect }) {
  const { locale, t } = useLocale();
  const effectName = getSpellEffectName(effect.effect, locale);
  const auraName = effect.aura > 0 ? getSpellAuraName(effect.aura, locale) : '';
  const meta: string[] = [];
  if (effect.min !== 0 || effect.max !== 0) {
    meta.push(
      t('spells.detail.effect.value', {
        min: formatEffectNumber(effect.min),
        max: formatEffectNumber(effect.max),
      }),
    );
  }
  if (effect.radiusYards > 0) {
    meta.push(t('spells.detail.effect.radius', { radius: formatEffectNumber(effect.radiusYards) }));
  }
  if (effect.ticks > 0) {
    meta.push(t('spells.detail.effect.ticks', { ticks: effect.ticks }));
  }
  if (effect.auraPeriodMs > 0) {
    meta.push(
      t('spells.detail.effect.period', { sec: formatEffectNumber(effect.auraPeriodMs / 1000) }),
    );
  }
  if (effect.chainTargets > 0) {
    meta.push(t('spells.detail.effect.chain', { count: effect.chainTargets }));
  }

  return (
    <div className="rounded-md border border-edge-subtle bg-canvas p-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs font-bold text-gold">
          {t('spells.detail.effect.title', { index: effect.index })}
        </span>
        <span className="text-sm text-ink">
          {[effectName, auraName].filter((name) => name !== '').join(' · ') || '—'}
        </span>
      </div>
      {meta.length > 0 && <p className="mt-1 text-xs text-ink-soft">{meta.join(' · ')}</p>}
      {(effect.item !== null || effect.creature !== null || effect.triggerSpell !== null) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
          {effect.item && (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-ink-muted">{t('spells.detail.effect.item')}</span>
              <ItemLink
                id={effect.item.id}
                nameZh={effect.item.nameZh}
                nameEn={effect.item.nameEn}
                quality={effect.item.quality}
                icon={effect.item.icon}
                showIcon
              />
            </span>
          )}
          {effect.creature && (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-ink-muted">{t('spells.detail.effect.creature')}</span>
              <NpcLink
                id={effect.creature.id}
                nameZh={effect.creature.nameZh}
                nameEn={effect.creature.nameEn}
              />
            </span>
          )}
          {effect.triggerSpell && (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-ink-muted">{t('spells.detail.effect.trigger')}</span>
              <SpellLink
                id={effect.triggerSpell.id}
                nameZh={effect.triggerSpell.nameZh}
                nameEn={effect.triggerSpell.nameEn}
                rankZh={effect.triggerSpell.rankZh}
                schoolMask={effect.triggerSpell.schoolMask}
                icon={effect.triggerSpell.icon}
                showIcon
              />
            </span>
          )}
        </div>
      )}
    </div>
  );
}
