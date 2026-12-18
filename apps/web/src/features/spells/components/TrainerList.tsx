import { formatMoney, type TrainerNpc } from '@acore-wowdb/shared';

import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SubHead } from '../../../components/ui/Detail';
import { useLocale } from '../../../lib/i18n';

export function TrainerList({ trainers }: { readonly trainers: readonly TrainerNpc[] }) {
  const { locale, t } = useLocale();
  if (trainers.length === 0) return null;
  return (
    <div>
      <SubHead>{t('spells.related.taughtByTrainers')}</SubHead>
      <ul className="flex flex-col gap-1.5 text-sm">
        {trainers.map((trainer, idx) => (
          <li key={`${trainer.id}-${idx}`} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <NpcLink
              id={trainer.id}
              nameZh={trainer.nameZh}
              nameEn={trainer.nameEn}
              rankType={trainer.rankType}
            />
            {trainer.subNameZh !== '' && (
              <span className="text-xs text-gold">&lt;{trainer.subNameZh}&gt;</span>
            )}
            {trainer.cost > 0 && (
              <span className="text-xs text-ink-soft">
                {t('spells.related.trainerCost', { cost: formatMoney(trainer.cost, locale) })}
              </span>
            )}
            {trainer.reqLevel > 0 && (
              <span className="text-xs text-ink-soft">
                {t('spells.related.trainerReqLevel', { level: trainer.reqLevel })}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
