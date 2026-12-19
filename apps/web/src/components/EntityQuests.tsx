import type { EntityQuests, ItemQuests, QuestRef } from '@acore-wowdb/shared';

import { type MessageKey, useLocale } from '../lib/i18n';
import { QuestLink } from './tooltip/QuestLink';
import { Badge } from './ui/Badge';
import { SubHead } from './ui/Detail';
import { Section } from './ui/Section';

function QuestRefList({
  labelKey,
  quests,
}: {
  readonly labelKey: MessageKey;
  readonly quests: readonly (QuestRef & { readonly choice?: boolean; readonly count?: number })[];
}) {
  const { locale, t } = useLocale();
  if (quests.length === 0) return null;
  return (
    <div>
      <SubHead>{t(labelKey)}</SubHead>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {quests.map((quest) => (
          <li key={quest.id} className="flex items-center gap-1.5">
            <QuestLink id={quest.id} nameZh={quest.titleZh} nameEn={quest.titleEn} />
            <span className="font-mono text-xs text-ink-muted">
              {quest.questLevel.toLocaleString(locale)}
            </span>
            {quest.choice && <Badge tone="gold">{t('quests.item.choice')}</Badge>}
            {quest.count !== undefined && quest.count > 0 && (
              <span className="font-mono text-xs text-ink-soft">×{quest.count}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function hasAny(quests: EntityQuests | ItemQuests): boolean {
  return Object.values(quests).some((list) => list.length > 0);
}

/** NPC / 物体详情的「任务」区：开始 / 结束 / 作为目标；全部为空时整块不渲染 */
export function EntityQuestsPanel({
  quests,
  pending,
}: {
  readonly quests?: EntityQuests;
  readonly pending: boolean;
}) {
  const { t } = useLocale();
  if (!pending && (quests === undefined || !hasAny(quests))) return null;
  return (
    <Section title={t('quests.related.title')}>
      {pending && <p className="text-sm text-ink-soft">{t('quests.related.loading')}</p>}
      {quests && (
        <div className="space-y-3">
          <QuestRefList labelKey="quests.related.starts" quests={quests.starts} />
          <QuestRefList labelKey="quests.related.ends" quests={quests.ends} />
          <QuestRefList labelKey="quests.related.objectiveOf" quests={quests.objectiveOf} />
        </div>
      )}
    </Section>
  );
}

/** 物品详情的「任务」区：使用开启 / 奖励（可选标记 + 数量）/ 需上交 / 作为提供物品 */
export function ItemQuestsPanel({
  quests,
  pending,
}: {
  readonly quests?: ItemQuests;
  readonly pending: boolean;
}) {
  const { t } = useLocale();
  if (!pending && (quests === undefined || !hasAny(quests))) return null;
  return (
    <Section title={t('quests.related.title')}>
      {pending && <p className="text-sm text-ink-soft">{t('quests.related.loading')}</p>}
      {quests && (
        <div className="space-y-3">
          <QuestRefList labelKey="quests.item.starts" quests={quests.starts} />
          <QuestRefList labelKey="quests.item.rewardedBy" quests={quests.rewardedBy} />
          <QuestRefList labelKey="quests.item.requiredBy" quests={quests.requiredBy} />
          <QuestRefList labelKey="quests.item.providedFor" quests={quests.providedFor} />
        </div>
      )}
    </Section>
  );
}
