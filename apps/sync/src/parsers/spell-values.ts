/**
 * 法术数值口径（AoWoW `SpellList::calculateAmountForCurrent` / `createCastTimeForCurrent` 同源）：
 * 描述文本里的 `$s/$m/$M/$o` 按 80 级（受 MaxLevel 封顶）折算；`RPPL × (level − BaseLevel)` 取整后叠加到基础值，
 * 不再减 SpellLevel（AoWoW 原版 `!$attr & PASSIVE` 恒为假，且 BaseLevel 与 SpellLevel 几乎总相等）。
 * 全部为纯函数：零数据库 / 零文件 I/O。
 */

import type { MountType } from '@acore-wowdb/shared';

import type { SpellDbcTables, SpellEffectSource, SpellRow } from '../extractors/spell.extractor.js';
import { MAX_PLAYER_LEVEL } from './quest-rewards.js';

/** SpellAttributes */
export const SPELL_ATTR0_REQ_AMMO = 0x02;
export const SPELL_ATTR0_ON_NEXT_SWING = 0x04 | 0x400;
export const SPELL_ATTR0_TRADESPELL = 0x20;
export const SPELL_ATTR0_PASSIVE = 0x40;
/** 客户端不展示（GM / 内部触发用） */
export const SPELL_ATTR0_HIDDEN_CLIENTSIDE = 0x80;
/** SpellAttributesEx */
export const SPELL_ATTR1_CHANNELED = 0x04 | 0x40;
/** SpellAttributesEx3：不显示距离 */
export const SPELL_ATTR3_DONT_DISPLAY_RANGE = 0x40000000;
/** SpellAttributesEx6：不显示冷却 */
export const SPELL_ATTR6_DONT_DISPLAY_COOLDOWN = 0x01;
/** SpellAttributesEx7：作弊法术，普通玩家不可施放 */
export const SPELL_ATTR7_IS_CHEAT_SPELL = 0x08;

export const SPELL_EFFECT_SCHOOL_DAMAGE = 2;
export const SPELL_EFFECT_APPLY_AURA = 6;
export const SPELL_EFFECT_CREATE_ITEM = 24;
export const SPELL_EFFECT_SUMMON = 28;
export const SPELL_EFFECT_LEARN_SPELL = 36;
export const SPELL_EFFECT_TRADE_SKILL = 47;
/** Apply Glyph：雕文物品「使用」法术，MiscValue 即 GlyphProperties.dbc ID */
export const SPELL_EFFECT_APPLY_GLYPH = 74;
export const SPELL_EFFECT_ENCHANT_ITEM = 53;
export const SPELL_EFFECT_ENCHANT_ITEM_TEMPORARY = 54;
export const SPELL_EFFECT_LEARN_PET_SPELL = 57;
export const SPELL_EFFECT_CREATE_RANDOM_ITEM = 59;
export const SPELL_EFFECT_CREATE_MANA_GEM = 66;
export const SPELL_EFFECT_SCRIPT_EFFECT = 77;
export const SPELL_EFFECT_ATTACK = 78;
export const SPELL_EFFECT_ENCHANT_HELD_ITEM = 92;
export const SPELL_EFFECT_TITAN_GRIP = 155;
export const SPELL_EFFECT_ENCHANT_ITEM_PRISMATIC = 156;
export const SPELL_EFFECT_CREATE_ITEM_2 = 157;

export const SPELL_AURA_DUMMY = 4;
/** MOD_MOUNTED：坐骑法术的唯一可靠标识（本服无 Mount.dbc） */
export const SPELL_AURA_MOUNTED = 78;

/** AoWoW `EFFECTS_ITEM_CREATE`：产出物品的效果 */
export const EFFECTS_ITEM_CREATE: ReadonlySet<number> = new Set([24, 34, 59, 66, 157]);
/** AoWoW `EFFECTS_TRIGGER`：触发其他法术的效果 */
export const EFFECTS_TRIGGER: ReadonlySet<number> = new Set([
  3, 17, 18, 32, 101, 140, 141, 142, 148, 151, 152, 155, 160, 164,
]);
/** AoWoW `AURAS_TRIGGER` */
export const AURAS_TRIGGER: ReadonlySet<number> = new Set([4, 23, 42, 48, 109, 226, 227, 236, 284]);
/** AoWoW `EFFECTS_TEACH`：教会其他法术的效果 */
export const EFFECTS_TEACH: ReadonlySet<number> = new Set([36, 57]);
/** AoWoW `EFFECTS_ENCHANTMENT` */
export const EFFECTS_ENCHANTMENT: ReadonlySet<number> = new Set([53, 54, 92, 156]);
/** AoWoW `AURAS_ITEM_CREATE` */
export const AURAS_ITEM_CREATE: ReadonlySet<number> = new Set([86]);

/** 名称含这些标记的法术只供内部触发，列表与搜索不可见 */
const INTERNAL_NAME_PATTERN = /\((OLD|NYI|Deprecated)\)/i;

/** 骑术 SkillLine 与骑速等级门槛：≥ 225 飞行骑术，75 / 150 地面骑术 */
export const RIDING_SKILL_LINE = 762;
export const RIDING_RANK_FLYING = 225;
/** 专业 SkillLine：裁缝 197 / 制皮 202 的坐骑必定飞行 */
const FLYING_PROFESSION_SKILL_LINES: ReadonlySet<number> = new Set([197, 202]);

/** 坐骑法术对应的触发物品所需技能 */
export interface MountItemSkill {
  readonly requiredSkill: number;
  readonly requiredSkillRank: number;
}

export type SpellValueTables = Pick<SpellDbcTables, 'castTimes' | 'durations' | 'radii' | 'ranges'>;

/** AoWoW `getEffectAmount`：DieSides 为骰子面数，最小值 = Base + 1 */
export function getEffectAmount(effect: SpellEffectSource): { min: number; max: number } {
  const add = effect.dieSides;
  return { min: add ? effect.basePoints + 1 : effect.basePoints, max: effect.basePoints + add };
}

export interface AmountInput {
  readonly min: number;
  readonly max: number;
}

/** `$m/$M/$s/$o` 的 op/oparg：`$/10;s1` 之类先对基础值做运算 */
export interface AmountOperator {
  readonly op: string;
  readonly arg: number;
}

const OPERATORS: Readonly<Record<string, (a: number, b: number) => number>> = {
  '+': (a, b) => a + b,
  '-': (a, b) => a - b,
  '*': (a, b) => a * b,
  '/': (a, b) => a / b,
  '%': (a, b) => a % b,
  '^': (a, b) => a ^ b,
};

export function applyAmountOperator(value: number, operator: AmountOperator | null): number {
  if (!operator) return value;
  return (OPERATORS[operator.op] ?? ((a: number) => a))(value, operator.arg);
}

/**
 * AoWoW `calculateAmountForCurrent`：`level = clamp(charLevel, BaseLevel, MaxLevel > 0 ? MaxLevel : 80)`，
 * `maxBase = trunc((level − BaseLevel) × RPPL) × nTicks`，先对 min / max / RPPL 施加 op。
 */
export function calculateAmountForCurrent(
  spell: SpellRow,
  effIdx: number,
  charLevel = MAX_PLAYER_LEVEL,
  nTicks = 1,
  operator: AmountOperator | null = null,
): AmountInput {
  const effect = spell.effects[effIdx - 1];
  if (!effect) return { min: 0, max: 0 };

  const amount = getEffectAmount(effect);
  let min = amount.min * nTicks;
  let max = amount.max * nTicks;
  let rppl = effect.realPointsPerLevel;
  if (operator) {
    min = applyAmountOperator(min, operator);
    max = applyAmountOperator(max, operator);
    rppl = applyAmountOperator(rppl, operator);
  }

  let maxBase = 0;
  if (rppl) {
    let level = charLevel;
    if (level > spell.maxLevel && spell.maxLevel > 0) level = spell.maxLevel;
    else if (level < spell.baseLevel) level = spell.baseLevel;
    maxBase = Math.trunc((level - spell.baseLevel) * rppl) * nTicks;
  }
  return { min: min + maxBase, max: max + maxBase };
}

/** AoWoW `createCastTimeForCurrent`：`base + perLevel × (min(max, lvl) − base)`，下限 Min，需要弹药的远程法术 +500ms */
export function resolveCastTimeMs(
  spell: SpellRow,
  tables: SpellValueTables,
  charLevel = MAX_PLAYER_LEVEL,
): number {
  const cast = tables.castTimes.get(spell.castingTimeIndex) ?? { base: 0, perLevel: 0, min: 0 };
  const max = spell.maxLevel || MAX_PLAYER_LEVEL;
  const lvl = Math.min(Math.max(charLevel, spell.baseLevel), max);
  let time = cast.base + cast.perLevel * (Math.min(max, lvl) - spell.baseLevel);
  if (time < cast.min) time = cast.min;
  if (requiresAmmo(spell)) time += 500;
  return time;
}

/** 冷却 = max(RecoveryTime, CategoryRecoveryTime)；0 表示无冷却 */
export function resolveCooldownMs(spell: SpellRow): number {
  return Math.max(spell.recoveryTime, spell.categoryRecoveryTime);
}

/** 描述文本 `$d` 用的持续时长：SpellDuration 基础值，不随等级变化 */
export function resolveDurationMs(spell: SpellRow, tables: SpellValueTables): number {
  return tables.durations.get(spell.durationIndex)?.duration ?? 0;
}

export function isChanneled(spell: SpellRow): boolean {
  return (spell.attributesEx & SPELL_ATTR1_CHANNELED) !== 0;
}

export function replacesAutoHit(spell: SpellRow): boolean {
  return (spell.attributes & SPELL_ATTR0_ON_NEXT_SWING) !== 0;
}

export function isPassive(spell: SpellRow): boolean {
  return (spell.attributes & SPELL_ATTR0_PASSIVE) !== 0;
}

export function requiresAmmo(spell: SpellRow): boolean {
  return (spell.attributes & SPELL_ATTR0_REQ_AMMO) !== 0;
}

/** 专业配方：首个效果为 TradeSkill（47）或带 TRADESPELL 标记 */
export function isTradeSkill(spell: SpellRow): boolean {
  return (
    spell.effects[0]?.effect === SPELL_EFFECT_TRADE_SKILL ||
    (spell.attributes & SPELL_ATTR0_TRADESPELL) !== 0
  );
}

/** 隐藏距离：Ex3 DONT_DISPLAY_RANGE 或顺劈斩（下一次近战） */
export function hidesRange(spell: SpellRow): boolean {
  return (spell.attributesEx3 & SPELL_ATTR3_DONT_DISPLAY_RANGE) !== 0 || replacesAutoHit(spell);
}

export function hidesCooldown(spell: SpellRow): boolean {
  return (spell.attributesEx6 & SPELL_ATTR6_DONT_DISPLAY_COOLDOWN) !== 0;
}

/** 客户端隐藏 / 作弊法术：列表与搜索不可见 */
export function isHiddenSpell(spell: SpellRow): boolean {
  return (
    (spell.attributes & SPELL_ATTR0_HIDDEN_CLIENTSIDE) !== 0 ||
    (spell.attributesEx7 & SPELL_ATTR7_IS_CHEAT_SPELL) !== 0
  );
}

/** 名称含 `(OLD)` / `(NYI)` / `(Deprecated)` 的内部法术 */
export function hasInternalName(spell: SpellRow): boolean {
  return INTERNAL_NAME_PATTERN.test(spell.nameZh) || INTERNAL_NAME_PATTERN.test(spell.rankZh);
}

/** AoWoW `canCreateItem`：产出物品的效果槽位（1–3） */
export function getItemCreateEffects(spell: SpellRow): number[] {
  const idx: number[] = [];
  for (let i = 0; i < spell.effects.length; i++) {
    const effect = spell.effects[i]!;
    if (
      (EFFECTS_ITEM_CREATE.has(effect.effect) || AURAS_ITEM_CREATE.has(effect.aura)) &&
      effect.itemType > 0
    ) {
      idx.push(i + 1);
    }
  }
  return idx;
}

/** AoWoW `canTriggerSpell`：触发其他法术的效果槽位（1–3），返回 [槽位, 触发的法术 ID] */
export function getTriggeredSpells(spell: SpellRow): { effectIndex: number; spellId: number }[] {
  const out: { effectIndex: number; spellId: number }[] = [];
  for (let i = 0; i < spell.effects.length; i++) {
    const effect = spell.effects[i]!;
    if (!EFFECTS_TRIGGER.has(effect.effect) && !AURAS_TRIGGER.has(effect.aura)) continue;
    if (
      effect.aura === SPELL_AURA_DUMMY ||
      effect.triggerSpell > 0 ||
      (effect.effect === SPELL_EFFECT_TITAN_GRIP && effect.miscValue > 0)
    ) {
      if (effect.triggerSpell > 0) out.push({ effectIndex: i + 1, spellId: effect.triggerSpell });
    }
  }
  return out;
}

/** AoWoW `canTeachSpell`：教会其他法术的效果槽位 */
export function getTaughtSpells(spell: SpellRow): { effectIndex: number; spellId: number }[] {
  const out: { effectIndex: number; spellId: number }[] = [];
  for (let i = 0; i < spell.effects.length; i++) {
    const effect = spell.effects[i]!;
    if (EFFECTS_TEACH.has(effect.effect) && effect.triggerSpell > 0) {
      out.push({ effectIndex: i + 1, spellId: effect.triggerSpell });
    }
  }
  return out;
}

/** AoWoW `canEnchantmentItem` */
export function getEnchantmentEffects(spell: SpellRow): number[] {
  const idx: number[] = [];
  for (let i = 0; i < spell.effects.length; i++) {
    if (EFFECTS_ENCHANTMENT.has(spell.effects[i]!.effect)) idx.push(i + 1);
  }
  return idx;
}

/** 坐骑识别：带 MOD_MOUNTED 光环的效果槽位，`miscValue` 为坐骑生物 ID */
export function resolveMountCreatureId(spell: SpellRow): number | null {
  for (const effect of spell.effects) {
    if (effect.effect === SPELL_EFFECT_APPLY_AURA && effect.aura === SPELL_AURA_MOUNTED) {
      return effect.miscValue;
    }
  }
  return null;
}

/**
 * 坐骑类型：由学会该法术的物品所需技能判断——骑术 ≥ 225 或裁缝 / 制皮坐骑为飞行，
 * 其余为地面。速度档：飞行 225+ 为 280%，骑术 150 为 100%，75 为 60%。
 */
export function resolveMountType(itemSkill: MountItemSkill | null): MountType {
  if (!itemSkill) return 'ground';
  if (
    (itemSkill.requiredSkill === RIDING_SKILL_LINE &&
      itemSkill.requiredSkillRank >= RIDING_RANK_FLYING) ||
    FLYING_PROFESSION_SKILL_LINES.has(itemSkill.requiredSkill)
  ) {
    return 'flying';
  }
  return 'ground';
}

/** 坐骑速度（%）：飞行骑术 225 → 280%，150 → 100%，75 → 60% */
export function resolveMountSpeed(mountType: MountType, itemSkill: MountItemSkill | null): number {
  if (mountType === 'flying') return 280;
  const rank = itemSkill?.requiredSkillRank ?? 0;
  return rank >= 150 ? 100 : 60;
}

/** SkillLineAbility 分类 → 本站法术分类（职业 7 / 天赋由 Talent 决定 / 专业 11 / 辅助 9 / 武器 6 / 护甲 8 / 语言 10 / 雕文 12） */
export function resolveCategoryFromSkillCategory(categoryId: number): number {
  switch (categoryId) {
    case 6:
      return 5;
    case 7:
      return 1;
    case 8:
      return 6;
    case 9:
      return 4;
    case 10:
      return 7;
    case 11:
      return 3;
    case 12:
      return 9;
    default:
      return 0;
  }
}

/**
 * 配方难度阈值（客户端配色口径）：橙色从学会等级起，到学会与绿色门槛的中点转黄，
 * 达到 TrivialSkillLineRankLow 转绿，达到 TrivialSkillLineRankHigh 转灰；门槛为 0 的非配方条目各档等于学会等级。
 */
export function resolveRecipeThresholds(
  learn: number,
  trivialLow: number,
  trivialHigh: number,
): { orange: number; yellow: number; green: number; gray: number } {
  const green = Math.max(learn, trivialLow);
  const gray = Math.max(green, trivialHigh);
  return { orange: learn, yellow: Math.trunc((learn + green) / 2), green, gray };
}
