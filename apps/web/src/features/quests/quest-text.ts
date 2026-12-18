import type { Locale, QuestObjective } from '@acore-wowdb/shared';

export function pickObjectiveText(objective: QuestObjective, locale: Locale): string {
  const primary = locale === 'en-US' ? objective.textEn : objective.textZh;
  return primary !== '' ? primary : locale === 'en-US' ? objective.textZh : objective.textEn;
}
