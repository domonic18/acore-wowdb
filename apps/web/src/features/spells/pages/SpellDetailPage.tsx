import {
  formatMoney,
  formatSpellCastTime,
  formatSpellPowerCost,
  formatSpellRange,
  formatSpellTime,
  getSpellCategoryName,
  getSpellSchoolName,
} from '@acore-wowdb/shared';
import { useParams } from 'react-router';

import { ClassIconRow } from '../../../components/ClassIcons';
import { EntityLinks } from '../../../components/EntityLinks';
import { EntityPreviewsPanel } from '../../../components/EntityPreviewsPanel';
import { ItemIcon } from '../../../components/ItemIcon';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipPreviewSection } from '../../../components/tooltip/TooltipPreviewSection';
import { Badge } from '../../../components/ui/Badge';
import { DetailSection, FactGrid, SubHead, factsOf } from '../../../components/ui/Detail';
import { DetailLoading, DetailStatus } from '../../../components/ui/DetailStatus';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ApiError } from '../../../lib/api';
import { classIdsOfMask } from '../../../lib/class-icons';
import { useEntityName, useLocale } from '../../../lib/i18n';
import { schoolColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { CastByNpcList } from '../components/CastByNpcList';
import { EffectCard } from '../components/EffectCard';
import { SpellItemList } from '../components/SpellItemList';
import { SpellRefList } from '../components/SpellRefList';
import { TrainerList } from '../components/TrainerList';
import { useSpellDetail, useSpellRelated } from '../hooks';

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
    classIdsOfMask(spell.classMask).length > 0
      ? ['spells.detail.fact.classes', <ClassIconRow key="classes" mask={spell.classMask} />]
      : null,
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
        <TooltipPreviewSection
          titleKey="spells.detail.tooltipPreview"
          loadingKey="spells.detail.tooltipLoading"
          tooltip={tooltip}
        />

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
    </section>
  );
}
