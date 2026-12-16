import type { EntityQuests, ItemQuests, QuestRef } from '@acore-wowdb/shared';

import { type MessageKey, useLocale } from '../lib/i18n';
import { QuestLink } from './tooltip/QuestLink';

const PANEL_CLASS = 'rounded border border-[#2a2d33] bg-[#12151a] p-4';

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
      <h3 className="mb-1.5 text-xs font-bold tracking-wider text-[#a39f93] uppercase">
        {t(labelKey)}
      </h3>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {quests.map((quest) => (
          <li key={quest.id} className="flex items-center gap-1.5">
            <QuestLink id={quest.id} nameZh={quest.titleZh} nameEn={quest.titleEn} />
            <span className="font-mono text-xs text-[#7d7a70]">
              {quest.questLevel.toLocaleString(locale)}
            </span>
            {quest.choice && (
              <span className="rounded border border-[#664d1f] bg-[#2a2110] px-1.5 py-0.5 text-[10px] text-[#ffd100]">
                {t('quests.item.choice')}
              </span>
            )}
            {quest.count !== undefined && quest.count > 0 && (
              <span className="font-mono text-xs text-[#a39f93]">×{quest.count}</span>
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
    <section className={PANEL_CLASS}>
      <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('quests.related.title')}</h2>
      {pending && <p className="text-sm text-[#a39f93]">{t('quests.related.loading')}</p>}
      {quests && (
        <div className="space-y-3">
          <QuestRefList labelKey="quests.related.starts" quests={quests.starts} />
          <QuestRefList labelKey="quests.related.ends" quests={quests.ends} />
          <QuestRefList labelKey="quests.related.objectiveOf" quests={quests.objectiveOf} />
        </div>
      )}
    </section>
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
    <section className={PANEL_CLASS}>
      <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('quests.related.title')}</h2>
      {pending && <p className="text-sm text-[#a39f93]">{t('quests.related.loading')}</p>}
      {quests && (
        <div className="space-y-3">
          <QuestRefList labelKey="quests.item.starts" quests={quests.starts} />
          <QuestRefList labelKey="quests.item.rewardedBy" quests={quests.rewardedBy} />
          <QuestRefList labelKey="quests.item.requiredBy" quests={quests.requiredBy} />
          <QuestRefList labelKey="quests.item.providedFor" quests={quests.providedFor} />
        </div>
      )}
    </section>
  );
}
