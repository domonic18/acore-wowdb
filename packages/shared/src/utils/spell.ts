import {
  ITEM_SPELL_TRIGGER_NAMES_EN,
  ITEM_SPELL_TRIGGER_NAMES_ZH,
  MOUNT_TYPE_NAMES_EN,
  MOUNT_TYPE_NAMES_ZH,
  SPELL_AURA_NAMES_EN,
  SPELL_AURA_NAMES_ZH,
  SPELL_CATEGORY_NAMES_EN,
  SPELL_CATEGORY_NAMES_ZH,
  SPELL_EFFECT_NAMES_EN,
  SPELL_EFFECT_NAMES_ZH,
  SPELL_POWER_NAMES_EN,
  SPELL_POWER_NAMES_ZH,
  SPELL_SCHOOL_NAMES_EN,
  SPELL_SCHOOL_NAMES_ZH,
} from '../constants/spell.js';
import type { MountType, SpellCategoryType } from '../constants/spell.js';
import type { Locale } from '../constants/locale.js';

/** SpellRange.dbc Flags：1 近战范围，2 远程（最小距离按 +5 码显示） */
export const SPELL_RANGE_MELEE = 1;
export const SPELL_RANGE_RANGED = 2;

/** AoWoW `Lang::formatTime(ms, 'spell', kind)`：取最高非零档位并保留换算小数 */
export type SpellTimeKind = 'duration' | 'castTime' | 'cooldown';

/** [0 ms, 秒, 分钟, 小时, 天]；时长保留 2 位、施法 / 冷却保留 3 位有效数字 */
const SPELL_TIME_TABLE: Readonly<
  Record<Locale, Readonly<Record<SpellTimeKind, readonly [string, string, string, string, string]>>>
> = {
  'zh-CN': {
    duration: ['直到主动取消', '%s 秒', '%s 分钟', '%s 小时', '%s 天'],
    castTime: ['瞬发法术', '%s 秒施法时间', '%s 分钟施法时间', '%s 小时施法时间', '%s 天施法时间'],
    cooldown: ['即时冷却', '%s 秒冷却时间', '%s 分钟冷却时间', '%s 小时冷却时间', '%s 天冷却时间'],
  },
  'en-US': {
    duration: ['Until cancelled', '%s sec', '%s min', '%s hour', '%s days'],
    castTime: ['Instant cast', '%s sec cast', '%s min cast', '%s hour cast', '%s day cast'],
    cooldown: [
      'Instant cooldown',
      '%s sec cooldown',
      '%s min cooldown',
      '%s hour cooldown',
      '%s day cooldown',
    ],
  },
};

/** 档位 i → 上一档的换算倍数（秒 ← ms 1000、分钟 ← 秒 60 …） */
const TIME_UNIT_MULT: readonly number[] = [0, 1000, 60, 60, 24];

/** PHP `%.Ng`：保留 N 位有效数字并去掉尾零 */
function formatSignificant(value: number, precision: number): string {
  return Number(value.toPrecision(precision)).toString();
}

export function formatSpellTime(ms: number, kind: SpellTimeKind, locale: Locale): string {
  const table = SPELL_TIME_TABLE[locale][kind];
  const total = Number.isFinite(ms) ? Math.max(0, Math.trunc(ms)) : 0;
  if (total === 0) {
    return table[0];
  }

  const parts = [
    total % 1000,
    Math.floor(total / 1000) % 60,
    Math.floor(total / 60_000) % 60,
    Math.floor(total / 3_600_000) % 24,
    Math.floor(total / 86_400_000),
  ];
  let carry = 0;
  for (let unit = 4; unit > 0; unit--) {
    carry += parts[unit]!;
    if (table[unit] && (carry || unit === 1)) {
      const value = carry + parts[unit - 1]! / TIME_UNIT_MULT[unit]!;
      return table[unit]!.replace('%s', formatSignificant(value, kind === 'duration' ? 2 : 3));
    }
    carry *= TIME_UNIT_MULT[unit]!;
  }
  return table[0];
}

export interface SpellCastTimeInput {
  /** 已按等级解析的施法时间（含远程武器 +500ms），ms */
  readonly castTimeMs: number;
  readonly channeled: boolean;
  readonly replacesAutoHit: boolean;
  readonly requiresAmmo: boolean;
  readonly powerType: number;
  readonly powerCost: number;
}

/** AoWoW `createCastTimeForCurrent`：正数走时长表，0 按引导 / 顺劈 / 弹药 / 法力消耗区分文案 */
export function formatSpellCastTime(input: SpellCastTimeInput, locale: Locale): string {
  if (input.castTimeMs > 0) {
    return formatSpellTime(input.castTimeMs, 'castTime', locale);
  }
  if (input.channeled) {
    return locale === 'zh-CN' ? '需引导' : 'Channeled';
  }
  if (input.castTimeMs < 0 || (input.powerType === 0 && input.powerCost > 0)) {
    return formatSpellTime(0, 'castTime', locale);
  }
  if (input.replacesAutoHit) {
    return locale === 'zh-CN' ? '下一次近战武器攻击' : 'Next melee';
  }
  if (input.requiresAmmo) {
    return locale === 'zh-CN' ? '攻击速度' : 'Weapon speed';
  }
  return locale === 'zh-CN' ? '瞬发' : 'Instant';
}

export interface SpellRangeInput {
  /** SpellRange 敌方最小 / 最大距离与友方最大距离 */
  readonly minHostile: number;
  readonly maxHostile: number;
  readonly maxFriend: number;
  readonly flags: number;
  /** SpellRange DisplayName（本服 DBC 仅 zhCN 有值） */
  readonly name: string;
  /** AttributesEx3 SPELL_ATTR3_DONT_DISPLAY_RANGE */
  readonly hidden: boolean;
  readonly replacesAutoHit: boolean;
}

/** AoWoW `createRangesForCurrent`（nfuwow 口径：`35 码 (中远程)`） */
export function formatSpellRange(input: SpellRangeInput, locale: Locale): string {
  if (!(input.maxHostile > 0) || input.hidden || input.replacesAutoHit) {
    return '';
  }
  const zh = locale === 'zh-CN';
  if (input.flags === SPELL_RANGE_MELEE) {
    return zh ? '近战范围' : 'Melee Range';
  }
  if (input.maxHostile >= 50_000) {
    return zh ? '无限范围' : 'Unlimited Range';
  }

  const yard = zh ? '码' : 'yd';
  const suffix = input.name ? ` (${input.name})` : '';
  const minHostile = input.minHostile + (input.flags === SPELL_RANGE_RANGED ? 5 : 0);
  if (minHostile > 0) {
    return `${minHostile}-${input.maxHostile} ${yard}${suffix}`;
  }
  if (input.maxHostile !== input.maxFriend) {
    return zh
      ? `敌方 ${input.maxHostile} 码 / 友方 ${input.maxFriend} 码`
      : `${input.maxHostile} yd hostile / ${input.maxFriend} yd friendly`;
  }
  return `${input.maxHostile} ${yard}${suffix}`;
}

/** 资源消耗的显示倍率（怒气 / 符文能量在 DBC 里放大 10 倍，快乐 1000 倍） */
const POWER_DISPLAY_MOD: Readonly<Record<number, number>> = { 1: 10, 4: 1000, 6: 10 };

export interface SpellPowerCostInput {
  readonly powerType: number;
  readonly powerCost: number;
  readonly powerCostPct: number;
  readonly powerPerSecond: number;
  readonly powerCostPerLevel: number;
}

export function getSpellPowerName(powerType: number, locale: Locale): string {
  return (locale === 'en-US' ? SPELL_POWER_NAMES_EN : SPELL_POWER_NAMES_ZH)[powerType] ?? '';
}

/** 按显示倍率折算后的资源消耗（怒气 200 → 20）；快乐值客户端不显示，返回 null */
export function resolveSpellPowerCost(
  input: SpellPowerCostInput,
): { cost: number; perSecond: number } | null {
  if (input.powerType === 4) {
    return null;
  }
  const mod = POWER_DISPLAY_MOD[input.powerType] ?? 1;
  return { cost: input.powerCost / mod, perSecond: input.powerPerSecond / mod };
}

/** AoWoW `createPowerCostForCurrent`：百分比优先于固定消耗，再附加每秒 / 每级消耗 */
export function formatSpellPowerCost(input: SpellPowerCostInput, locale: Locale): string {
  const zh = locale === 'zh-CN';
  const resolved = resolveSpellPowerCost(input);
  if (!resolved) {
    return '';
  }

  const powerName = getSpellPowerName(input.powerType, locale);
  let text = '';
  if (input.powerCostPct > 0) {
    text += zh
      ? `${input.powerCostPct}% 的基础${powerName}`
      : `${input.powerCostPct}% of base ${powerName.toLowerCase()}`;
  } else if (resolved.cost > 0 || resolved.perSecond > 0 || input.powerCostPerLevel > 0) {
    const cost = Math.trunc(resolved.cost);
    const perSecond = Math.trunc(resolved.perSecond);
    if (resolved.perSecond > 0) {
      text += zh
        ? `${cost}点${powerName}，外加每秒${perSecond}点`
        : `${cost} ${powerName}, plus ${perSecond} per sec`;
    } else {
      text += zh ? `${cost}${powerName}` : `${cost} ${powerName}`;
    }
  }

  if (input.powerCostPerLevel > 0) {
    text += zh
      ? `，加${input.powerCostPerLevel}每级`
      : `, plus ${input.powerCostPerLevel} per level`;
  }
  return text;
}

/** 学派位掩码 → 名称列表（火焰 | 冰霜 → ['火焰', '冰霜']），未知位忽略 */
export function getSpellSchoolNames(schoolMask: number, locale: Locale): string[] {
  const table = locale === 'en-US' ? SPELL_SCHOOL_NAMES_EN : SPELL_SCHOOL_NAMES_ZH;
  return Object.keys(table)
    .map(Number)
    .filter((flag) => (schoolMask & flag) !== 0)
    .map((flag) => table[flag]!);
}

/** 学派名称（多学派以顿号 / 逗号连接），0 掩码返回空串 */
export function getSpellSchoolName(schoolMask: number, locale: Locale): string {
  const names = getSpellSchoolNames(schoolMask, locale);
  return names.join(locale === 'zh-CN' ? '、' : ', ');
}

export function getSpellCategoryName(categoryType: number, locale: Locale): string {
  return (
    (locale === 'en-US' ? SPELL_CATEGORY_NAMES_EN : SPELL_CATEGORY_NAMES_ZH)[
      categoryType as SpellCategoryType
    ] ?? ''
  );
}

export function getMountTypeName(mountType: MountType, locale: Locale): string {
  return (locale === 'en-US' ? MOUNT_TYPE_NAMES_EN : MOUNT_TYPE_NAMES_ZH)[mountType];
}

export function getSpellEffectName(effectId: number, locale: Locale): string {
  return (locale === 'en-US' ? SPELL_EFFECT_NAMES_EN : SPELL_EFFECT_NAMES_ZH)[effectId] ?? '';
}

export function getSpellAuraName(auraId: number, locale: Locale): string {
  return (locale === 'en-US' ? SPELL_AURA_NAMES_EN : SPELL_AURA_NAMES_ZH)[auraId] ?? '';
}

/** item_template.spelltrigger_N 的槽位语义名；未定义的取值（3）返回空串 */
export function getItemSpellTriggerName(trigger: number, locale: Locale): string {
  return (
    (locale === 'en-US' ? ITEM_SPELL_TRIGGER_NAMES_EN : ITEM_SPELL_TRIGGER_NAMES_ZH)[trigger] ?? ''
  );
}

/** 配方客户端配色：技能 < yellow 为橙色（必升）→ < green 为黄色 → < gray 为绿色，此后灰色（不再升） */
export function getRecipeDifficultyColor(
  skillLevel: number,
  thresholds: {
    readonly orange: number;
    readonly yellow: number;
    readonly green: number;
    readonly gray: number;
  },
): 'orange' | 'yellow' | 'green' | 'gray' {
  if (skillLevel < thresholds.yellow) return 'orange';
  if (skillLevel < thresholds.green) return 'yellow';
  if (skillLevel < thresholds.gray) return 'green';
  return 'gray';
}
