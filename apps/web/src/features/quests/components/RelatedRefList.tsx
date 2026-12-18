import type { QuestRelatedRef } from '@acore-wowdb/shared';
import type { LucideIcon } from 'lucide-react';

import { SubHead } from '../../../components/ui/Detail';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { RelatedRefLink } from './RelatedRefLink';

export function RelatedRefList({
  labelKey,
  refs,
  icon: Icon,
  iconClassName,
}: {
  readonly labelKey: MessageKey;
  readonly refs: readonly QuestRelatedRef[];
  readonly icon: LucideIcon;
  readonly iconClassName: string;
}) {
  const { t } = useLocale();
  if (refs.length === 0) return null;
  return (
    <div>
      <SubHead>
        <span className="inline-flex items-center gap-1.5">
          <Icon className={`h-3.5 w-3.5 ${iconClassName}`} />
          {t(labelKey)}
        </span>
      </SubHead>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {refs.map((entity, idx) => (
          <li
            key={`${entity.entityType}-${entity.id}-${idx}`}
            className="flex items-center gap-1.5"
          >
            <Icon className={`h-3.5 w-3.5 shrink-0 ${iconClassName}`} />
            <RelatedRefLink entity={entity} />
          </li>
        ))}
      </ul>
    </div>
  );
}
