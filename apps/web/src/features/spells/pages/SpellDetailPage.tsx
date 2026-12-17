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
import { type ReactNode } from 'react';
import { Link, useParams } from 'react-router';

import { EntityLinks } from '../../../components/EntityLinks';
import { EntityPreviewsPanel } from '../../../components/EntityPreviewsPanel';
import { EntitySoundsPanel } from '../../../components/EntitySounds';
import { ItemIcon } from '../../../components/ItemIcon';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { ApiError } from '../../../lib/api';
import { type MessageKey, LIST_SEPARATOR, useEntityName, useLocale } from '../../../lib/i18n';
import { schoolColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { useSpellDetail, useSpellRelated } from '../hooks';

type Fact = readonly [labelKey: MessageKey, value: ReactNode];

const SECTION_CLASS = 'rounded border border-[#2a2d33] bg-[#12151a] p-4';
const SUBHEAD_CLASS = 'mb-1.5 text-xs font-bold tracking-wider text-[#a39f93] uppercase';

function factsOf(entries: readonly (Fact | null)[]): Fact[] {
  return entries.filter((entry): entry is Fact => entry !== null);
}

function formatEffectNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/, '');
}

function FactGrid({ title, facts }: { readonly title: string; readonly facts: readonly Fact[] }) {
  const { t } = useLocale();
  return (
    <div className={SECTION_CLASS}>
      <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{title}</h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        {facts.map(([labelKey, value]) => (
          <div key={labelKey} className="flex flex-col">
            <dt className="text-xs text-[#7d7a70]">{t(labelKey)}</dt>
            <dd className="text-[#e6e1d3]">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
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
      <h3 className={SUBHEAD_CLASS}>{t(labelKey)}</h3>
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
      <h3 className={SUBHEAD_CLASS}>{t(labelKey)}</h3>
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
              {triggerName !== '' && (
                <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[10px] text-[#a39f93]">
                  {triggerName}
                </span>
              )}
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
      <h3 className={SUBHEAD_CLASS}>{t('spells.related.castByNpcs')}</h3>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {npcs.map((npc) => (
          <li key={npc.id} className="flex flex-wrap items-center gap-1.5">
            <NpcLink id={npc.id} nameZh={npc.nameZh} nameEn={npc.nameEn} rankType={npc.rankType} />
            {npc.subNameZh !== '' && (
              <span className="text-xs text-[#ffd100]">&lt;{npc.subNameZh}&gt;</span>
            )}
            <span className="font-mono text-xs text-[#7d7a70]">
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
      <h3 className={SUBHEAD_CLASS}>{t('spells.related.taughtByTrainers')}</h3>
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
              <span className="text-xs text-[#ffd100]">&lt;{trainer.subNameZh}&gt;</span>
            )}
            {trainer.cost > 0 && (
              <span className="text-xs text-[#a39f93]">
                {t('spells.related.trainerCost', { cost: formatMoney(trainer.cost, locale) })}
              </span>
            )}
            {trainer.reqLevel > 0 && (
              <span className="text-xs text-[#a39f93]">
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
    <div className="rounded border border-[#2a2d33] bg-[#0b0d10] p-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs font-bold text-[#ffd100]">
          {t('spells.detail.effect.title', { index: effect.index })}
        </span>
        <span className="text-sm text-[#e6e1d3]">
          {[effectName, auraName].filter((name) => name !== '').join(' · ') || '—'}
        </span>
      </div>
      {meta.length > 0 && <p className="mt-1 text-xs text-[#a39f93]">{meta.join(' · ')}</p>}
      {(effect.item !== null || effect.creature !== null || effect.triggerSpell !== null) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
          {effect.item && (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#7d7a70]">{t('spells.detail.effect.item')}</span>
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
              <span className="text-xs text-[#7d7a70]">{t('spells.detail.effect.creature')}</span>
              <NpcLink
                id={effect.creature.id}
                nameZh={effect.creature.nameZh}
                nameEn={effect.creature.nameEn}
              />
            </span>
          )}
          {effect.triggerSpell && (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#7d7a70]">{t('spells.detail.effect.trigger')}</span>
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
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">{t('spells.detail.invalidId')}</p>
        <Link to="/spells" className="text-sm text-[#ffd100] hover:underline">
          {t('spells.detail.back')}
        </Link>
      </section>
    );
  }

  if (isPending) {
    return <p className="py-6 text-sm text-[#a39f93]">{t('spells.detail.loading')}</p>;
  }

  if (isError || !spell) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">
          {isNotFound ? t('spells.detail.notFound', { id }) : t('spells.detail.loadFailed')}
        </p>
        <Link to="/spells" className="text-sm text-[#ffd100] hover:underline">
          {t('spells.detail.back')}
        </Link>
      </section>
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
      <div className="text-xs text-[#a39f93]">
        <Link to="/spells" className="hover:text-[#ffd100]">
          {t('spells.dbTitle')}
        </Link>
        <span className="mx-2">/</span>
        <span>#{spell.id}</span>
      </div>

      <header className="flex flex-wrap items-start gap-4">
        <ItemIcon icon={spell.icon} name={name.primary} color={color} size="lg" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold leading-tight" style={{ color }}>
              {name.primary}
            </h1>
            {spell.rankZh !== '' && (
              <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-2 py-0.5 text-xs text-[#e6e1d3]">
                {spell.rankZh}
              </span>
            )}
          </div>
          {name.secondary !== '' && <p className="text-sm text-[#a39f93]">{name.secondary}</p>}
        </div>
        <EntityLinks
          type="spell"
          id={spell.id}
          nameZh={spell.nameZh}
          nameEn={spell.nameEn}
          className="ml-auto self-start"
        />
      </header>

      <EntityPreviewsPanel previews={spell.previews} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#a39f93]">
            {t('spells.detail.tooltipPreview')}
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4 text-xs text-[#7d7a70]">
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
        <section className={SECTION_CLASS}>
          <h2 className="mb-3 text-sm font-bold text-[#ffd100]">
            {t('spells.detail.description')}
          </h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-[#e6e1d3]">
            {description}
          </p>
        </section>
      )}

      {spell.auraParsedZh !== '' && (
        <section className={SECTION_CLASS}>
          <h2 className="mb-3 text-sm font-bold text-[#ffd100]">
            {t('spells.detail.auraDescription')}
          </h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-[#ffd100]">
            {spell.auraParsedZh}
          </p>
        </section>
      )}

      {spell.effects.length > 0 && (
        <section className={SECTION_CLASS}>
          <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('spells.detail.effects')}</h2>
          <div className="space-y-2">
            {spell.effects.map((effect) => (
              <EffectCard key={effect.index} effect={effect} />
            ))}
          </div>
        </section>
      )}

      {spell.reagents.length > 0 && (
        <section className={SECTION_CLASS}>
          <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('spells.detail.reagents')}</h2>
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
                  <span className="font-mono text-xs text-[#a39f93]">×{reagent.count}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {related && hasRelated && (
        <section className={SECTION_CLASS}>
          <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('spells.related.title')}</h2>
          <div className="space-y-4">
            {talent !== null && (
              <div>
                <h3 className={SUBHEAD_CLASS}>{t('spells.related.talent')}</h3>
                <p className="text-sm text-[#e6e1d3]">
                  <span>{talentName.primary}</span>
                  {talentName.secondary !== '' && (
                    <span className="ml-1.5 text-xs text-[#7d7a70]">{talentName.secondary}</span>
                  )}
                  {talentTabName !== '' && (
                    <span className="ml-2 text-xs text-[#a39f93]">{talentTabName}</span>
                  )}
                  <span className="ml-2 text-xs text-[#7d7a70]">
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
        </section>
      )}

      <EntitySoundsPanel kind="spell" sounds={spell.sounds ?? []} />
    </section>
  );
}
