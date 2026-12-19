import type { ItemSetType } from '@acore-wowdb/shared';

/** T2 及以上团队套装的最低部件装等（T1 / 地下城套装最高 66–70） */
const TIER_MIN_MAX_ITEM_LEVEL = 76;
const TIER_MIN_PIECES = 5;
const DUNGEON_MIN_PIECES = 3;

const PVP_NAME = /角斗士|竞争者|争夺者|元帅|督军|血卫士|军团士兵|少校|司令|挑战者/;
const EVENT_NAME = /冬幕节|万圣节|丰收节|啤酒节|新年|情人节|复活节|焰火|仲夏|春节|节日/;

/**
 * ItemSet.dbc 无分类列，按优先级推导套装类型：
 * 专业（RequiredSkillID > 0）→ PvP（角斗士 / 军衔名）→ 节日 → 团队套装（≥5 件且最高装等 ≥ 76）
 * → 副本套装（≥3 件）→ 其他。
 */
export function classifyItemSetType(input: {
  readonly nameZh: string;
  readonly requiredSkillId: number;
  readonly pieceCount: number;
  readonly maxItemLevel: number;
}): ItemSetType {
  if (input.requiredSkillId > 0) return 'profession';
  if (PVP_NAME.test(input.nameZh)) return 'pvp';
  if (EVENT_NAME.test(input.nameZh)) return 'event';
  if (input.pieceCount >= TIER_MIN_PIECES && input.maxItemLevel >= TIER_MIN_MAX_ITEM_LEVEL) {
    return 'tier';
  }
  if (input.pieceCount >= DUNGEON_MIN_PIECES) return 'dungeon';
  return 'other';
}
