import {
  formatMoney,
  formatSpellCastTime,
  formatSpellPowerCost,
  formatSpellRange,
  formatSpellTime,
  getAllowableClassLabels,
  getItemSpellTriggerName,
  getSpellAuraName,
  getSpellCategoryName,
  getSpellEffectName,
  getSpellSchoolName,
  type SpellEffect,
  type SpellItemRef,
  type SpellNpcRef,
  type SpellRef,
  type TrainerNpc,
} from '@acore-wowdb/shared';
import { useParams } from 'react-router';

import { EntityLinks } from '../../../components/EntityLinks';
import { EntityPreviewsPanel } from '../../../components/EntityPreviewsPanel';
import { EntitySoundsPanel } from '../../../components/EntitySounds';
import { ItemIcon } from '../../../components/ItemIcon';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { Badge } from '../../../components/ui/Badge';
import { DetailSection, FactGrid, SubHead, factsOf } from '../../../components/ui/Detail';
import { DetailLoading, DetailStatus } from '../../../components/ui/DetailStatus';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ApiError } from '../../../lib/api';
import { type MessageKey, LIST_SEPARATOR, useEntityName, useLocale } from '../../../lib/i18n';
import { schoolColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { useSpellDetail, useSpellRelated } from '../hooks';

function formatEffectNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

function SpellRefList({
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

function SpellItemList({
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

function CastByNpcList({ npcs }: { readonly npcs: readonly SpellNpcRef[] }) {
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
              {npc.minLevel === npc.maxLevel ? npc.maxLevel : `${npc.minLevel} - ${npc.maxLevel}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TrainerList({ trainers }: { readonly trainers: readonly TrainerNpc[] }) {
  const { locale, t } = useLocale();
  if (trainers.length === 0) return null;
  return (
    <div>
      <SubHead>{t('spells.related.taughtByTrainers')}</SubHead>
      <ul className="flex flex-col gap-1.5 text-sm">
        {trainers.map((trainer, idx) => (
          <li key={`${trainer.id}-${idx}`} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <NpcLink
              id={trainer.id}
              nameZh={trainer.nameZh}
              nameEn={trainer.nameEn}
              rankType={trainer.rankType}
            />
            {trainer.subNameZh !== '' && (
              <span className="text-xs text-gold">&lt;{trainer.subNameZh}&gt;</span>
            )}
            {trainer.cost > 0 && (
              <span className="text-xs text-ink-soft">
                {t('spells.related.trainerCost', { cost: formatMoney(trainer.cost, locale) })}
              </span>
            )}
            {trainer.reqLevel > 0 && (
              <span className="text-xs text-ink-soft">
                {t('spells.related.trainerReqLevel', { level: trainer.reqLevel })}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EffectCard({ effect }: { readonly effect: SpellEffect }) {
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

export function SpellDetailPage() {
  const { locale, t } = useLocale();
  const { id: rawId } = useParams();
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;

  const { data: spell, isPending, isError, error } = useSpellDetail(id);
  const { data: related } = useSpellRelated(id);
  const { data: tooltip } = useTooltip('spell', id, id > 0);
  const name = useEntityName(spell?.nameZh ?? '', spell?.nameEn ?? '');
  const talentName = useEntityName(related?.talent?.nameZh ?? '', related?.talent?.nameEn ?? '');
  usePageTitle(spell ? t('spells.detail.pageTitle', { name: name.primary }) : t('spells.title'));

  if (id <= 0) {
    return (
      <DetailStatus
        variant="invalid"
        id={id}
        listTo="/spells"
        backLabelKey="spells.detail.back"
        invalidKey="spells.detail.invalidId"
        notFoundKey="spells.detail.notFound"
        loadFailedKey="spells.detail.loadFailed"
      />
    );
  }

  if (isPending) {
    return <DetailLoading loadingKey="spells.detail.loading" />;
  }

  if (isError || !spell) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <DetailStatus
        variant={isNotFound ? 'notFound' : 'error'}
        id={id}
        listTo="/spells"
        backLabelKey="spells.detail.back"
        invalidKey="spells.detail.invalidId"
        notFoundKey="spells.detail.notFound"
        loadFailedKey="spells.detail.loadFailed"
      />
    );
  }

  const { detail } = spell;
  const color = schoolColor(spell.schoolMask);
  const classLabels = getAllowableClassLabels(spell.classMask, locale);
  const listSeparator = LIST_SEPARATOR[locale];
  const castTimeText = formatSpellCastTime(
    {
      castTimeMs: spell.castTimeMs,
      channeled: detail.channeled,
      replacesAutoHit: detail.replacesAutoHit,
      requiresAmmo: detail.requiresAmmo,
      powerType: detail.powerType,
      powerCost: detail.powerCost,
    },
    locale,
  );
  const costText = formatSpellPowerCost(
    {
      powerType: detail.powerType,
      powerCost: detail.powerCost,
      powerCostPct: detail.powerCostPct,
      powerPerSecond: detail.powerPerSecond,
      powerCostPerLevel: detail.powerCostPerLevel,
    },
    locale,
  );
  const rangeText = detail.range
    ? formatSpellRange(
        {
          minHostile: detail.range.minHostile,
          maxHostile: detail.range.maxHostile,
          maxFriend: detail.range.maxFriend,
          flags: detail.range.flags,
          name: detail.range.nameZh,
          hidden: detail.hidesRange,
          replacesAutoHit: detail.replacesAutoHit,
        },
        locale,
      )
    : '';

  const basicFacts = factsOf([
    ['spells.detail.fact.id', `#${spell.id}`],
    ['spells.detail.fact.rank', spell.rankZh || '—'],
    ['spells.detail.fact.school', getSpellSchoolName(spell.schoolMask, locale) || '—'],
    ['spells.detail.fact.category', getSpellCategoryName(spell.categoryType, locale) || '—'],
    ['spells.detail.fact.level', spell.spellLevel > 0 ? String(spell.spellLevel) : '—'],
    classLabels.length > 0 ? ['spells.detail.fact.classes', classLabels.join(listSeparator)] : null,
    spell.trainingCost !== null
      ? ['spells.detail.fact.trainingCost', formatMoney(spell.trainingCost, locale)]
      : null,
  ]);

  const detailFacts = factsOf([
    ['spells.detail.fact.castTime', castTimeText],
    costText !== '' ? ['spells.detail.fact.cost', costText] : null,
    spell.cooldownMs > 0 && !detail.hidesCooldown
      ? ['spells.detail.fact.cooldown', formatSpellTime(spell.cooldownMs, 'cooldown', locale)]
      : null,
    spell.durationMs > 0
      ? ['spells.detail.fact.duration', formatSpellTime(spell.durationMs, 'duration', locale)]
      : null,
    rangeText !== '' ? ['spells.detail.fact.range', rangeText] : null,
    detail.gcdMs > 0
      ? ['spells.detail.fact.gcd', formatSpellTime(detail.gcdMs, 'duration', locale)]
      : null,
    detail.maxTargets > 0 ? ['spells.detail.fact.maxTargets', String(detail.maxTargets)] : null,
  ]);

  const description = spell.descriptionParsedZh || spell.descriptionRawZh;
  const hasRelated =
    related !== undefined &&
    (related.triggeredByItems.length > 0 ||
      related.taughtByItems.length > 0 ||
      related.taughtBySpells.length > 0 ||
      related.teaches.length > 0 ||
      related.triggers.length > 0 ||
      related.triggeredBy.length > 0 ||
      related.castByNpcs.length > 0 ||
      related.taughtByTrainers.length > 0 ||
      related.talent !== null);
  const talent = related?.talent ?? null;
  const talentTabName =
    talent === null
      ? ''
      : locale === 'en-US'
        ? talent.tabNameEn || talent.tabNameZh
        : talent.tabNameZh || talent.tabNameEn;

  return (
    <section className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: t('spells.dbTitle'), to: '/spells' }, { label: `#${spell.id}` }]}
        icon={<ItemIcon icon={spell.icon} name={name.primary} color={color} size="lg" />}
        title={<span style={{ color }}>{name.primary}</span>}
        subtitle={name.secondary}
        meta={spell.rankZh !== '' ? <Badge tone="gold">{spell.rankZh}</Badge> : undefined}
        actions={
          <EntityLinks type="spell" id={spell.id} nameZh={spell.nameZh} nameEn={spell.nameEn} />
        }
      />

      <EntityPreviewsPanel previews={spell.previews} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold tracking-wider text-ink-soft uppercase">
            {t('spells.detail.tooltipPreview')}
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded-panel border border-edge bg-panel p-4 text-xs text-ink-muted shadow-panel">
              {t('spells.detail.tooltipLoading')}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <FactGrid title={t('spells.detail.basicInfo')} facts={basicFacts} />
          <FactGrid title={t('spells.detail.spellDetails')} facts={detailFacts} />
        </div>
      </div>

      {description !== '' && (
        <DetailSection title={t('spells.detail.description')}>
          <p className="text-sm leading-relaxed whitespace-pre-line text-ink">{description}</p>
        </DetailSection>
      )}

      {spell.auraParsedZh !== '' && (
        <DetailSection title={t('spells.detail.auraDescription')}>
          <p className="text-sm leading-relaxed whitespace-pre-line text-gold">
            {spell.auraParsedZh}
          </p>
        </DetailSection>
      )}

      {spell.effects.length > 0 && (
        <DetailSection title={t('spells.detail.effects')}>
          <div className="space-y-2">
            {spell.effects.map((effect) => (
              <EffectCard key={effect.index} effect={effect} />
            ))}
          </div>
        </DetailSection>
      )}

      {spell.reagents.length > 0 && (
        <DetailSection title={t('spells.detail.reagents')}>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {spell.reagents.map((reagent) => (
              <li key={reagent.itemId} className="flex items-center gap-1.5">
                <ItemLink
                  id={reagent.itemId}
                  nameZh={reagent.nameZh}
                  nameEn={reagent.nameEn}
                  quality={reagent.quality}
                  icon={reagent.icon}
                  showIcon
                />
                {reagent.count > 1 && (
                  <span className="font-mono text-xs text-ink-soft">×{reagent.count}</span>
                )}
              </li>
            ))}
          </ul>
        </DetailSection>
      )}

      {related && hasRelated && (
        <DetailSection title={t('spells.related.title')}>
          <div className="space-y-4">
            {talent !== null && (
              <div>
                <SubHead>{t('spells.related.talent')}</SubHead>
                <p className="text-sm text-ink">
                  <span>{talentName.primary}</span>
                  {talentName.secondary !== '' && (
                    <span className="ml-1.5 text-xs text-ink-muted">{talentName.secondary}</span>
                  )}
                  {talentTabName !== '' && (
                    <span className="ml-2 text-xs text-ink-soft">{talentTabName}</span>
                  )}
                  <span className="ml-2 text-xs text-ink-muted">
                    {t('spells.related.talentMeta', {
                      tier: talent.tier,
                      column: talent.column,
                      maxRank: talent.maxRank,
                    })}
                  </span>
                </p>
              </div>
            )}
            <SpellItemList
              labelKey="spells.related.triggeredByItems"
              items={related.triggeredByItems}
            />
            <SpellItemList labelKey="spells.related.taughtByItems" items={related.taughtByItems} />
            <SpellRefList
              labelKey="spells.related.taughtBySpells"
              spells={related.taughtBySpells}
            />
            <SpellRefList labelKey="spells.related.teaches" spells={related.teaches} />
            <SpellRefList labelKey="spells.related.triggers" spells={related.triggers} />
            <SpellRefList labelKey="spells.related.triggeredBy" spells={related.triggeredBy} />
            <CastByNpcList npcs={related.castByNpcs} />
            <TrainerList trainers={related.taughtByTrainers} />
          </div>
        </DetailSection>
      )}

      <EntitySoundsPanel kind="spell" sounds={spell.sounds ?? []} />
    </section>
  );
}
