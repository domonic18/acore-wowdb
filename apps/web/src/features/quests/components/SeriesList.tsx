import type { QuestSeriesRef } from '@acore-wowdb/shared';

import { QuestLink } from '../../../components/tooltip/QuestLink';
import { Badge } from '../../../components/ui/Badge';
import { SubHead } from '../../../components/ui/Detail';
import { type MessageKey, useLocale } from '../../../lib/i18n';

const REQUIREMENT_KEYS: Readonly<Record<QuestSeriesRef['requirement'], MessageKey>> = {
  rewarded: 'quests.detail.requirement.rewarded',
  active: 'quests.detail.requirement.active',
  breadcrumb: 'quests.detail.requirement.breadcrumb',
};

export function SeriesList({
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
