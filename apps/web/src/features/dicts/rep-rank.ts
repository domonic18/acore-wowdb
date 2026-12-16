import type { MessageKey } from '../../lib/i18n';

/** 3.3.5 声望等级下限（`SharedDefines.h` ReputationRank），从高到低匹配；低于 -6000 为仇恨 */
const REP_RANK_KEYS: readonly (readonly [min: number, key: MessageKey])[] = [
  [42_000, 'dicts.factions.repRank.exalted'],
  [21_000, 'dicts.factions.repRank.revered'],
  [9_000, 'dicts.factions.repRank.honored'],
  [3_000, 'dicts.factions.repRank.friendly'],
  [0, 'dicts.factions.repRank.neutral'],
  [-3_000, 'dicts.factions.repRank.unfriendly'],
  [-6_000, 'dicts.factions.repRank.hostile'],
];

export function repRankKey(value: number): MessageKey {
  return REP_RANK_KEYS.find(([min]) => value >= min)?.[1] ?? 'dicts.factions.repRank.hated';
}
