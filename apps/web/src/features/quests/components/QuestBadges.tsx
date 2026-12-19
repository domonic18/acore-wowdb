import { QUEST_FLAGS, QUEST_SPECIAL_FLAGS, type QuestSummary } from '@acore-wowdb/shared';
import {
  type LucideIcon,
  Ban,
  CalendarDays,
  CalendarRange,
  EyeOff,
  Repeat,
  Share2,
  Users,
  Swords,
} from 'lucide-react';

import { Badge } from '../../../components/ui/Badge';
import { type MessageKey, useLocale } from '../../../lib/i18n';

export interface QuestBadgesProps {
  readonly isDaily: boolean;
  readonly isWeekly: boolean;
  readonly isRepeatable: boolean;
  /** detail_json 原值；列表行没有时省略 */
  readonly questFlags?: number;
  readonly specialFlags?: number;
  /** 列表可见性标志（CU_FLAGS.EXCLUDE_FOR_LISTVIEW），只有直达详情才会看到 */
  readonly excluded?: boolean;
  /** 运营禁用（核心 disables 表）：已打「已禁用」时不再重复显示内部徽章 */
  readonly serverDisabled?: boolean;
}

type BadgeKey = Extract<MessageKey, `quests.badge.${string}`>;

const BADGE_ICONS: Readonly<Record<BadgeKey, LucideIcon>> = {
  'quests.badge.daily': CalendarDays,
  'quests.badge.weekly': CalendarRange,
  'quests.badge.monthly': CalendarRange,
  'quests.badge.repeatable': Repeat,
  'quests.badge.sharable': Share2,
  'quests.badge.raid': Users,
  'quests.badge.pvp': Swords,
  'quests.badge.excluded': EyeOff,
  'quests.badge.serverDisabled': Ban,
};

/** 周期 / 规则徽章：日常 / 每周 / 每月 / 可重复 / 可分享 / 可团队 / PvP / 内部 / 已禁用 */
export function QuestBadges({
  isDaily,
  isWeekly,
  isRepeatable,
  questFlags = 0,
  specialFlags = 0,
  excluded = false,
  serverDisabled = false,
}: QuestBadgesProps) {
  const { t } = useLocale();
  const badges: BadgeKey[] = [];
  if (isDaily) badges.push('quests.badge.daily');
  if (isWeekly) badges.push('quests.badge.weekly');
  if ((specialFlags & QUEST_SPECIAL_FLAGS.MONTHLY) !== 0) badges.push('quests.badge.monthly');
  if (isRepeatable) badges.push('quests.badge.repeatable');
  if ((questFlags & QUEST_FLAGS.SHARABLE) !== 0) badges.push('quests.badge.sharable');
  if ((questFlags & QUEST_FLAGS.RAID) !== 0) badges.push('quests.badge.raid');
  if ((questFlags & QUEST_FLAGS.FLAGS_PVP) !== 0) badges.push('quests.badge.pvp');
  if (excluded && !serverDisabled) badges.push('quests.badge.excluded');
  if (serverDisabled) badges.push('quests.badge.serverDisabled');
  if (badges.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {badges.map((key) => {
        const Icon = BADGE_ICONS[key];
        return (
          <Badge
            key={key}
            tone={
              key === 'quests.badge.excluded' || key === 'quests.badge.serverDisabled'
                ? 'danger'
                : 'neutral'
            }
          >
            <Icon className="h-3 w-3" />
            {t(key)}
          </Badge>
        );
      })}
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
