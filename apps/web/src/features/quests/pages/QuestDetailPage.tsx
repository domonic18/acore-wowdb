import {
  formatDuration,
  formatMoney,
  getAllowableClassLabels,
  getAllowableRaceLabels,
  QUEST_SIDE_NAMES_EN,
  QUEST_SIDE_NAMES_ZH,
  renderQuestText,
  type Locale,
  type QuestDetail,
  type QuestItemReward,
  type QuestObjective,
  type QuestRelatedRef,
  type QuestSeriesRef,
  type QuestText,
} from '@acore-wowdb/shared';
import { type ReactNode } from 'react';
import { useParams } from 'react-router';

import { EntityLinks } from '../../../components/EntityLinks';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { ObjectLink } from '../../../components/tooltip/ObjectLink';
import { QuestLink } from '../../../components/tooltip/QuestLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { Badge } from '../../../components/ui/Badge';
import { DetailLoading, DetailStatus } from '../../../components/ui/DetailStatus';
import {
  DetailSection,
  FactGrid,
  SubHead,
  factsOf,
  type Fact,
} from '../../../components/ui/Detail';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ZoneLink } from '../../../components/ZoneLink';
import { ApiError } from '../../../lib/api';
import { type MessageKey, LIST_SEPARATOR, useEntityName, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { QuestBadges } from '../components/QuestBadges';
import { useQuestDetail } from '../hooks';

const REQUIREMENT_KEYS: Readonly<Record<QuestSeriesRef['requirement'], MessageKey>> = {
  rewarded: 'quests.detail.requirement.rewarded',
  active: 'quests.detail.requirement.active',
  breadcrumb: 'quests.detail.requirement.breadcrumb',
};

const TEXT_FIELDS: readonly (readonly [field: keyof QuestText, labelKey: MessageKey])[] = [
  ['objectives', 'quests.detail.text.objectives'],
  ['details', 'quests.detail.text.details'],
  ['requestItems', 'quests.detail.text.requestItems'],
  ['offerReward', 'quests.detail.text.offerReward'],
  ['completed', 'quests.detail.text.completed'],
  ['areaDescription', 'quests.detail.text.area'],
];

/** 当前语言文本为空时回落到另一语言（enUS 文本未回填前英文界面仍可读）；占位词随文本语言而非界面语言 */
function pickText(
  quest: QuestDetail,
  field: keyof QuestText,
  locale: Locale,
): { text: string; lang: Locale } {
  const { zh, en } = quest.detail.text;
  const primary = locale === 'en-US' ? en[field] : zh[field];
  if (primary !== '') return { text: primary, lang: locale };
  return locale === 'en-US'
    ? { text: zh[field], lang: 'zh-CN' }
    : { text: en[field], lang: 'en-US' };
}

function pickObjectiveText(objective: QuestObjective, locale: Locale): string {
  const primary = locale === 'en-US' ? objective.textEn : objective.textZh;
  return primary !== '' ? primary : locale === 'en-US' ? objective.textZh : objective.textEn;
}

// 变量名避开 ref：React Compiler 规则会把名为 ref 的标识符当作 React ref 并禁止渲染期访问
function RelatedRefLink({ entity }: { readonly entity: QuestRelatedRef }) {
  if (entity.entityType === 'npc') {
    return (
      <NpcLink
        id={entity.id}
        nameZh={entity.nameZh}
        nameEn={entity.nameEn}
        rankType={entity.rankType}
      />
    );
  }
  if (entity.entityType === 'object') {
    return <ObjectLink id={entity.id} nameZh={entity.nameZh} nameEn={entity.nameEn} />;
  }
  return (
    <ItemLink
      id={entity.id}
      nameZh={entity.nameZh}
      nameEn={entity.nameEn}
      quality={entity.quality}
      icon={entity.icon}
      showIcon
    />
  );
}

function ObjectiveRow({ objective }: { readonly objective: QuestObjective }) {
  const { locale, t } = useLocale();
  let content: ReactNode;
  let description = '';
  if (objective.type === 'player') {
    content = <span className="text-ink">{t('quests.detail.objective.player')}</span>;
  } else if (objective.ref) {
    content = <RelatedRefLink entity={objective.ref} />;
    description = pickObjectiveText(objective, locale);
  } else {
    const text = pickObjectiveText(objective, locale);
    content = text ? (
      <span className="text-ink">{text}</span>
    ) : (
      <span className="text-ink-muted">
        {t('quests.detail.objective.unresolved', { id: objective.id })}
      </span>
    );
  }
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      {content}
      {description !== '' && <span className="text-xs text-ink-soft">{description}</span>}
      {objective.count > 1 && (
        <span className="font-mono text-xs text-ink-soft">×{objective.count}</span>
      )}
    </li>
  );
}

function SeriesList({
  titleKey,
  refs,
}: {
  readonly titleKey: MessageKey;
  readonly refs: readonly QuestSeriesRef[];
}) {
  const { t } = useLocale();
  return (
    <div>
      <SubHead>{t(titleKey)}</SubHead>
      {refs.length === 0 ? (
        <p className="text-sm text-ink-muted">{t('quests.detail.seriesEmpty')}</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {refs.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center gap-2">
              <QuestLink id={entry.id} nameZh={entry.titleZh} nameEn={entry.titleEn} />
              <Badge>{t(REQUIREMENT_KEYS[entry.requirement])}</Badge>
              <span className="font-mono text-xs text-ink-muted">
                {entry.questLevel > 0 ? entry.questLevel : t('quests.level.dynamic')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RelatedRefList({
  labelKey,
  refs,
}: {
  readonly labelKey: MessageKey;
  readonly refs: readonly QuestRelatedRef[];
}) {
  const { t } = useLocale();
  if (refs.length === 0) return null;
  return (
    <div>
      <SubHead>{t(labelKey)}</SubHead>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {refs.map((entity, idx) => (
          <li key={`${entity.entityType}-${entity.id}-${idx}`}>
            <RelatedRefLink entity={entity} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function RewardItem({ reward }: { readonly reward: QuestItemReward }) {
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      <ItemLink
        id={reward.id}
        nameZh={reward.nameZh}
        nameEn={reward.nameEn}
        quality={reward.quality}
        icon={reward.icon}
        showIcon
      />
      {reward.count > 1 && <span className="font-mono text-xs text-ink-soft">×{reward.count}</span>}
    </li>
  );
}

export function QuestDetailPage() {
  const { locale, t } = useLocale();
  const { id: rawId } = useParams();
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;

  const { data: quest, isPending, isError, error } = useQuestDetail(id);
  const { data: tooltip } = useTooltip('quest', id, id > 0);
  const name = useEntityName(quest?.titleZh ?? '', quest?.titleEn ?? '');
  usePageTitle(quest ? t('quests.detail.pageTitle', { name: name.primary }) : t('quests.title'));

  if (id <= 0) {
    return (
      <DetailStatus
        variant="invalid"
        id={id}
        listTo="/quests"
        backLabelKey="quests.detail.back"
        invalidKey="quests.detail.invalidId"
        notFoundKey="quests.detail.notFound"
        loadFailedKey="quests.detail.loadFailed"
      />
    );
  }

  if (isPending) {
    return <DetailLoading loadingKey="quests.detail.loading" />;
  }

  if (isError || !quest) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <DetailStatus
        variant={isNotFound ? 'notFound' : 'error'}
        id={id}
        listTo="/quests"
        backLabelKey="quests.detail.back"
        invalidKey="quests.detail.invalidId"
        notFoundKey="quests.detail.notFound"
        loadFailedKey="quests.detail.loadFailed"
      />
    );
  }

  const { detail } = quest;
  const req = detail.requirements;
  const sideNames = locale === 'en-US' ? QUEST_SIDE_NAMES_EN : QUEST_SIDE_NAMES_ZH;
  const typeName =
    locale === 'en-US'
      ? detail.typeNameEn || detail.typeNameZh
      : detail.typeNameZh || detail.typeNameEn;
  const classLabels = getAllowableClassLabels(req.allowableClasses, locale);
  const raceLabels = getAllowableRaceLabels(req.allowableRaces, locale);
  const listSeparator = LIST_SEPARATOR[locale];

  const facts = factsOf([
    ['quests.detail.fact.id', `#${quest.id}`],
    [
      'quests.detail.fact.level',
      quest.questLevel > 0 ? String(quest.questLevel) : t('quests.level.dynamic'),
    ],
    ['quests.detail.fact.reqLevel', quest.minLevel > 80 ? '—' : String(quest.minLevel)],
    ['quests.detail.fact.side', sideNames[quest.side]],
    ['quests.detail.fact.type', typeName || '—'],
    quest.zoneOrSort < 0
      ? [
          'quests.detail.fact.category',
          (locale === 'en-US' ? detail.sortNameEn || detail.sortNameZh : detail.sortNameZh) ||
            `#${-quest.zoneOrSort}`,
        ]
      : quest.zoneOrSort > 0
        ? [
            'quests.detail.fact.zone',
            <ZoneLink
              key="zone"
              id={quest.zoneOrSort}
              nameZh={quest.zoneNameZh || `#${quest.zoneOrSort}`}
              nameEn={quest.zoneNameEn}
            />,
          ]
        : null,
    quest.rewardXp > 0 ? ['quests.detail.fact.xp', quest.rewardXp.toLocaleString(locale)] : null,
    quest.rewardMoney > 0
      ? ['quests.detail.fact.money', formatMoney(quest.rewardMoney, locale)]
      : null,
    req.requiredMoney > 0
      ? ['quests.detail.fact.moneyRequired', formatMoney(req.requiredMoney, locale)]
      : null,
    req.timeAllowedSec > 0
      ? ['quests.detail.fact.timeLimit', formatDuration(req.timeAllowedSec * 1000, locale)]
      : null,
    req.suggestedPlayers > 0
      ? ['quests.detail.fact.suggestedPlayers', String(req.suggestedPlayers)]
      : null,
    req.requiredSkillId > 0
      ? [
          'quests.detail.fact.skill',
          `#${req.requiredSkillId}${req.requiredSkillPoints > 0 ? ` (${req.requiredSkillPoints})` : ''}`,
        ]
      : null,
    req.repObjectives.length > 0
      ? [
          'quests.detail.fact.rep',
          req.repObjectives.map((rep) => `#${rep.factionId} ≥ ${rep.value}`).join(listSeparator),
        ]
      : null,
    req.requiredPlayerKills > 0
      ? ['quests.detail.fact.playerKills', String(req.requiredPlayerKills)]
      : null,
    classLabels.length > 0 ? ['quests.detail.fact.classes', classLabels.join(listSeparator)] : null,
    raceLabels.length > 0 ? ['quests.detail.fact.races', raceLabels.join(listSeparator)] : null,
    detail.rewards.spellCastId > 0
      ? ['quests.detail.fact.spellCast', `#${detail.rewards.spellCastId}`]
      : null,
    detail.rewards.displaySpellId > 0
      ? ['quests.detail.fact.spellDisplay', `#${detail.rewards.displaySpellId}`]
      : null,
    quest.providedItem
      ? [
          'quests.detail.providedItem',
          <ItemLink
            key="provided"
            id={quest.providedItem.id}
            nameZh={quest.providedItem.nameZh}
            nameEn={quest.providedItem.nameEn}
            quality={quest.providedItem.quality}
            icon={quest.providedItem.icon}
            showIcon
          />,
        ]
      : null,
  ]) satisfies Fact[];

  const textBlocks = TEXT_FIELDS.flatMap(([field, labelKey]) => {
    const picked = pickText(quest, field, locale);
    return picked.text !== ''
      ? [{ field, labelKey, text: renderQuestText(picked.text, picked.lang) }]
      : [];
  });

  const hasSeries =
    quest.series.prev.length > 0 || quest.series.next.length > 0 || quest.counterpart !== null;
  const hasItemRewards = quest.rewardItems.length > 0 || quest.choiceItems.length > 0;

  return (
    <section className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: t('quests.dbTitle'), to: '/quests' }, { label: `#${quest.id}` }]}
        title={name.primary}
        subtitle={name.secondary}
        meta={
          <>
            <QuestBadges
              isDaily={quest.isDaily}
              isWeekly={quest.isWeekly}
              isRepeatable={quest.isRepeatable}
              questFlags={detail.questFlags}
              specialFlags={detail.specialFlags}
              excluded={quest.excluded}
            />
            <span className="text-xs text-ink-muted">{typeName || '—'}</span>
          </>
        }
        actions={
          <EntityLinks
            type="quest"
            id={quest.id}
            level={quest.questLevel}
            nameZh={quest.titleZh}
            nameEn={quest.titleEn}
          />
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold tracking-wider text-ink-soft uppercase">
            {t('quests.detail.tooltipPreview')}
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded-panel border border-edge bg-panel p-4 text-xs text-ink-muted shadow-panel">
              {t('quests.detail.tooltipLoading')}
            </div>
          )}
        </div>

        <FactGrid title={t('quests.detail.basicInfo')} facts={facts} />
      </div>

      {hasSeries && (
        <DetailSection title={t('quests.detail.series')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <SeriesList titleKey="quests.detail.seriesPrev" refs={quest.series.prev} />
            <SeriesList titleKey="quests.detail.seriesNext" refs={quest.series.next} />
          </div>
          {quest.counterpart && (
            <div className="mt-3 border-t border-edge-subtle pt-3">
              <SubHead>{t('quests.detail.counterpart')}</SubHead>
              <QuestLink
                id={quest.counterpart.id}
                nameZh={quest.counterpart.titleZh}
                nameEn={quest.counterpart.titleEn}
              />
            </div>
          )}
        </DetailSection>
      )}

      <DetailSection title={t('quests.detail.objectives')}>
        {quest.objectives.length === 0 ? (
          <p className="text-sm text-ink-muted">{t('quests.detail.objectivesEmpty')}</p>
        ) : (
          <ul className="space-y-1.5">
            {quest.objectives.map((objective, idx) => (
              <ObjectiveRow
                key={`${objective.type}-${objective.id}-${idx}`}
                objective={objective}
              />
            ))}
          </ul>
        )}
      </DetailSection>

      {textBlocks.length > 0 && (
        <DetailSection title={t('quests.detail.text')}>
          <div className="grid gap-4 lg:grid-cols-2">
            {textBlocks.map(({ field, labelKey, text }) => (
              <div key={field}>
                <SubHead>{t(labelKey)}</SubHead>
                <p className="text-sm leading-relaxed whitespace-pre-line text-ink">{text}</p>
              </div>
            ))}
          </div>
        </DetailSection>
      )}

      <DetailSection title={t('quests.detail.rewards')}>
        <div className="space-y-3">
          {!hasItemRewards && (
            <p className="text-sm text-ink-muted">{t('quests.detail.rewardsNone')}</p>
          )}
          {quest.rewardItems.length > 0 && (
            <div>
              <SubHead>{t('quests.detail.rewardsFixed')}</SubHead>
              <ul className="flex flex-col gap-1.5">
                {quest.rewardItems.map((reward) => (
                  <RewardItem key={reward.id} reward={reward} />
                ))}
              </ul>
            </div>
          )}
          {quest.choiceItems.length > 0 && (
            <div>
              <SubHead>{t('quests.detail.rewardsChoice')}</SubHead>
              <ul className="flex flex-col gap-1.5">
                {quest.choiceItems.map((reward) => (
                  <RewardItem key={reward.id} reward={reward} />
                ))}
              </ul>
            </div>
          )}
          {detail.repRewards.length > 0 && (
            <div>
              <SubHead>{t('quests.detail.fact.repGain')}</SubHead>
              <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                {detail.repRewards.map((rep) => (
                  <li key={rep.factionId}>
                    <span className="text-ink">{rep.factionNameZh || `#${rep.factionId}`}</span>{' '}
                    <span className={rep.value >= 0 ? 'text-success' : 'text-danger'}>
                      {rep.value > 0 ? '+' : ''}
                      {rep.value}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </DetailSection>

      {(quest.providedBy.length > 0 || quest.turnedInBy.length > 0) && (
        <DetailSection title={t('quests.related.title')}>
          <div className="space-y-3">
            <RelatedRefList labelKey="quests.detail.providers" refs={quest.providedBy} />
            <RelatedRefList labelKey="quests.detail.turnins" refs={quest.turnedInBy} />
          </div>
        </DetailSection>
      )}
    </section>
  );
}
