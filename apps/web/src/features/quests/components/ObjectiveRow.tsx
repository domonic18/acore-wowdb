import type { QuestObjective } from '@acore-wowdb/shared';
import type { ReactNode } from 'react';

import { useLocale } from '../../../lib/i18n';
import { pickObjectiveText } from '../quest-text';
import { RelatedRefLink } from './RelatedRefLink';

export function ObjectiveRow({ objective }: { readonly objective: QuestObjective }) {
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
