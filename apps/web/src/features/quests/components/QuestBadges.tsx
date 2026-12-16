import { QUEST_FLAGS, QUEST_SPECIAL_FLAGS, type QuestSummary } from '@acore-wowdb/shared';

import { type MessageKey, useLocale } from '../../../lib/i18n';

const BADGE_CLASS =
  'rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[10px] text-[#a39f93]';

export interface QuestBadgesProps {
  readonly isDaily: boolean;
  readonly isWeekly: boolean;
  readonly isRepeatable: boolean;
  /** detail_json 原值；列表行没有时省略 */
  readonly questFlags?: number;
  readonly specialFlags?: number;
  /** 列表可见性标志（CU_FLAGS.EXCLUDE_FOR_LISTVIEW），只有直达详情才会看到 */
  readonly excluded?: boolean;
}

/** 周期 / 规则徽章：日常 / 每周 / 每月 / 可重复 / 可分享 / 可团队 / PvP / 内部 */
export function QuestBadges({
  isDaily,
  isWeekly,
  isRepeatable,
  questFlags = 0,
  specialFlags = 0,
  excluded = false,
}: QuestBadgesProps) {
  const { t } = useLocale();
  const badges: MessageKey[] = [];
  if (isDaily) badges.push('quests.badge.daily');
  if (isWeekly) badges.push('quests.badge.weekly');
  if ((specialFlags & QUEST_SPECIAL_FLAGS.MONTHLY) !== 0) badges.push('quests.badge.monthly');
  if (isRepeatable) badges.push('quests.badge.repeatable');
  if ((questFlags & QUEST_FLAGS.SHARABLE) !== 0) badges.push('quests.badge.sharable');
  if ((questFlags & QUEST_FLAGS.RAID) !== 0) badges.push('quests.badge.raid');
  if ((questFlags & QUEST_FLAGS.FLAGS_PVP) !== 0) badges.push('quests.badge.pvp');
  if (excluded) badges.push('quests.badge.excluded');
  if (badges.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {badges.map((key) => (
        <span key={key} className={BADGE_CLASS}>
          {t(key)}
        </span>
      ))}
    </span>
  );
}

type BadgeSource = Pick<QuestSummary, 'isDaily' | 'isWeekly' | 'isRepeatable'>;

export function SummaryBadges({ quest }: { readonly quest: BadgeSource }) {
  return (
    <QuestBadges
      isDaily={quest.isDaily}
      isWeekly={quest.isWeekly}
      isRepeatable={quest.isRepeatable}
    />
  );
}
