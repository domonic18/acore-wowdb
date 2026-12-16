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
import { Link, useParams } from 'react-router';

import { EntityLinks } from '../../../components/EntityLinks';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { ObjectLink } from '../../../components/tooltip/ObjectLink';
import { QuestLink } from '../../../components/tooltip/QuestLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { ZoneLink } from '../../../components/ZoneLink';
import { ApiError } from '../../../lib/api';
import { type MessageKey, LIST_SEPARATOR, useEntityName, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { QuestBadges } from '../components/QuestBadges';
import { useQuestDetail } from '../hooks';

type Fact = readonly [labelKey: MessageKey, value: ReactNode];

const SECTION_CLASS = 'rounded border border-[#2a2d33] bg-[#12151a] p-4';
const SUBHEAD_CLASS = 'mb-1.5 text-xs font-bold tracking-wider text-[#a39f93] uppercase';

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

function factsOf(entries: readonly (Fact | null)[]): Fact[] {
  return entries.filter((entry): entry is Fact => entry !== null);
}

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
    content = <span className="text-[#e6e1d3]">{t('quests.detail.objective.player')}</span>;
  } else if (objective.ref) {
    content = <RelatedRefLink entity={objective.ref} />;
    description = pickObjectiveText(objective, locale);
  } else {
    const text = pickObjectiveText(objective, locale);
    content = text ? (
      <span className="text-[#e6e1d3]">{text}</span>
    ) : (
      <span className="text-[#7d7a70]">
        {t('quests.detail.objective.unresolved', { id: objective.id })}
      </span>
    );
  }
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      {content}
      {description !== '' && <span className="text-xs text-[#a39f93]">{description}</span>}
      {objective.count > 1 && (
        <span className="font-mono text-xs text-[#a39f93]">×{objective.count}</span>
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
      <h3 className={SUBHEAD_CLASS}>{t(titleKey)}</h3>
      {refs.length === 0 ? (
        <p className="text-sm text-[#7d7a70]">{t('quests.detail.seriesEmpty')}</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {refs.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center gap-2">
              <QuestLink id={entry.id} nameZh={entry.titleZh} nameEn={entry.titleEn} />
              <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[10px] text-[#a39f93]">
                {t(REQUIREMENT_KEYS[entry.requirement])}
              </span>
              <span className="font-mono text-xs text-[#7d7a70]">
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
      <h3 className={SUBHEAD_CLASS}>{t(labelKey)}</h3>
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
      {reward.count > 1 && (
        <span className="font-mono text-xs text-[#a39f93]">×{reward.count}</span>
      )}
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
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">{t('quests.detail.invalidId')}</p>
        <Link to="/quests" className="text-sm text-[#ffd100] hover:underline">
          {t('quests.detail.back')}
        </Link>
      </section>
    );
  }

  if (isPending) {
    return <p className="py-6 text-sm text-[#a39f93]">{t('quests.detail.loading')}</p>;
  }

  if (isError || !quest) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">
          {isNotFound ? t('quests.detail.notFound', { id }) : t('quests.detail.loadFailed')}
        </p>
        <Link to="/quests" className="text-sm text-[#ffd100] hover:underline">
          {t('quests.detail.back')}
        </Link>
      </section>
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
  ]);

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
      <div className="text-xs text-[#a39f93]">
        <Link to="/quests" className="hover:text-[#ffd100]">
          {t('quests.dbTitle')}
        </Link>
        <span className="mx-2">/</span>
        <span>#{quest.id}</span>
      </div>

      <header className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold leading-tight text-[#ffd100]">{name.primary}</h1>
            <QuestBadges
              isDaily={quest.isDaily}
              isWeekly={quest.isWeekly}
              isRepeatable={quest.isRepeatable}
              questFlags={detail.questFlags}
              specialFlags={detail.specialFlags}
              excluded={quest.excluded}
            />
          </div>
          {name.secondary !== '' && <p className="text-sm text-[#a39f93]">{name.secondary}</p>}
          <p className="text-xs text-[#7d7a70]">{typeName || '—'}</p>
        </div>
        <EntityLinks
          type="quest"
          id={quest.id}
          level={quest.questLevel}
          nameZh={quest.titleZh}
          nameEn={quest.titleEn}
          className="ml-auto self-start"
        />
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#a39f93]">
            {t('quests.detail.tooltipPreview')}
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4 text-xs text-[#7d7a70]">
              {t('quests.detail.tooltipLoading')}
            </div>
          )}
        </div>

        <div className={SECTION_CLASS}>
          <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('quests.detail.basicInfo')}</h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {facts.map(([labelKey, value]) => (
              <div key={labelKey} className="flex flex-col">
                <dt className="text-xs text-[#7d7a70]">{t(labelKey)}</dt>
                <dd className="text-[#e6e1d3]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {hasSeries && (
        <section className={SECTION_CLASS}>
          <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('quests.detail.series')}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <SeriesList titleKey="quests.detail.seriesPrev" refs={quest.series.prev} />
            <SeriesList titleKey="quests.detail.seriesNext" refs={quest.series.next} />
          </div>
          {quest.counterpart && (
            <div className="mt-3 border-t border-[#2a2d33] pt-3">
              <h3 className={SUBHEAD_CLASS}>{t('quests.detail.counterpart')}</h3>
              <QuestLink
                id={quest.counterpart.id}
                nameZh={quest.counterpart.titleZh}
                nameEn={quest.counterpart.titleEn}
              />
            </div>
          )}
        </section>
      )}

      <section className={SECTION_CLASS}>
        <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('quests.detail.objectives')}</h2>
        {quest.objectives.length === 0 ? (
          <p className="text-sm text-[#7d7a70]">{t('quests.detail.objectivesEmpty')}</p>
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
      </section>

      {textBlocks.length > 0 && (
        <section className={SECTION_CLASS}>
          <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('quests.detail.text')}</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {textBlocks.map(({ field, labelKey, text }) => (
              <div key={field}>
                <h3 className={SUBHEAD_CLASS}>{t(labelKey)}</h3>
                <p className="whitespace-pre-line text-sm leading-relaxed text-[#e6e1d3]">{text}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={SECTION_CLASS}>
        <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('quests.detail.rewards')}</h2>
        <div className="space-y-3">
          {!hasItemRewards && (
            <p className="text-sm text-[#7d7a70]">{t('quests.detail.rewardsNone')}</p>
          )}
          {quest.rewardItems.length > 0 && (
            <div>
              <h3 className={SUBHEAD_CLASS}>{t('quests.detail.rewardsFixed')}</h3>
              <ul className="flex flex-col gap-1.5">
                {quest.rewardItems.map((reward) => (
                  <RewardItem key={reward.id} reward={reward} />
                ))}
              </ul>
            </div>
          )}
          {quest.choiceItems.length > 0 && (
            <div>
              <h3 className={SUBHEAD_CLASS}>{t('quests.detail.rewardsChoice')}</h3>
              <ul className="flex flex-col gap-1.5">
                {quest.choiceItems.map((reward) => (
                  <RewardItem key={reward.id} reward={reward} />
                ))}
              </ul>
            </div>
          )}
          {detail.repRewards.length > 0 && (
            <div>
              <h3 className={SUBHEAD_CLASS}>{t('quests.detail.fact.repGain')}</h3>
              <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                {detail.repRewards.map((rep) => (
                  <li key={rep.factionId}>
                    <span className="text-[#e6e1d3]">
                      {rep.factionNameZh || `#${rep.factionId}`}
                    </span>{' '}
                    <span className={rep.value >= 0 ? 'text-[#1eff00]' : 'text-[#ff2020]'}>
                      {rep.value > 0 ? '+' : ''}
                      {rep.value}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {(quest.providedBy.length > 0 || quest.turnedInBy.length > 0) && (
        <section className={SECTION_CLASS}>
          <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('quests.related.title')}</h2>
          <div className="space-y-3">
            <RelatedRefList labelKey="quests.detail.providers" refs={quest.providedBy} />
            <RelatedRefList labelKey="quests.detail.turnins" refs={quest.turnedInBy} />
          </div>
        </section>
      )}
    </section>
  );
}
