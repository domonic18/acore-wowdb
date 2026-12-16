import { createHash } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';

import type { DbcSource, OpenedDbc } from './dbc/dbc-source.js';
import {
  GLYPH_PROPERTIES_FIELDS,
  GLYPH_PROPERTIES_LAYOUT,
  SKILL_LINE_ABILITY_FIELDS,
  SKILL_LINE_ABILITY_LAYOUT,
  SKILL_LINE_CATEGORY_FIELDS,
  SKILL_LINE_CATEGORY_LAYOUT,
  SKILL_LINE_FIELDS,
  SKILL_LINE_LAYOUT,
  SPELL_CAST_TIMES_FIELDS,
  SPELL_CAST_TIMES_LAYOUT,
  SPELL_DESCRIPTION_VARIABLES_FIELDS,
  SPELL_DESCRIPTION_VARIABLES_LAYOUT,
  SPELL_DIFFICULTY_FIELDS,
  SPELL_DIFFICULTY_LAYOUT,
  SPELL_DISPEL_TYPE_FIELDS,
  SPELL_DISPEL_TYPE_LAYOUT,
  SPELL_DURATION_FIELDS,
  SPELL_DURATION_LAYOUT,
  SPELL_FIELDS,
  SPELL_ICON_FIELDS,
  SPELL_ICON_LAYOUT,
  SPELL_LAYOUT,
  SPELL_MECHANIC_FIELDS,
  SPELL_MECHANIC_LAYOUT,
  SPELL_RADIUS_FIELDS,
  SPELL_RADIUS_LAYOUT,
  SPELL_RANGE_FIELDS,
  SPELL_RANGE_LAYOUT,
  TALENT_FIELDS,
  TALENT_LAYOUT,
  TALENT_TAB_FIELDS,
  TALENT_TAB_LAYOUT,
} from './dbc/layouts.js';
import type { WorldDbClient } from './world-db.js';

export const SPELL_EFFECT_SLOTS = 3;
export const SPELL_REAGENT_SLOTS = 8;
const TALENT_RANK_SLOTS = 9;
/** item_template 的固定法术槽位数 */
const ITEM_SPELL_SLOTS = 5;

export interface SpellEffectSource {
  readonly effect: number;
  readonly dieSides: number;
  readonly realPointsPerLevel: number;
  readonly basePoints: number;
  readonly mechanic: number;
  readonly implicitTargetA: number;
  readonly implicitTargetB: number;
  readonly radiusIndex: number;
  readonly aura: number;
  readonly auraPeriod: number;
  readonly amplitude: number;
  readonly chainTargets: number;
  readonly itemType: number;
  readonly miscValue: number;
  readonly miscValueB: number;
  readonly triggerSpell: number;
  readonly pointsPerCombo: number;
  readonly bonusCoefficient: number;
}

export interface SpellRow {
  readonly id: number;
  readonly category: number;
  readonly dispelType: number;
  readonly mechanic: number;
  /** SpellAttributes（Attr0） */
  readonly attributes: number;
  /** SpellAttributesEx（Attr1） */
  readonly attributesEx: number;
  /** SpellAttributesExB（Attr2） */
  readonly attributesEx2: number;
  /** SpellAttributesEx3：bit 0x40000000 不显示距离 */
  readonly attributesEx3: number;
  /** SpellAttributesExD（Attr4） */
  readonly attributesEx4: number;
  /** SpellAttributesExE（Attr5） */
  readonly attributesEx5: number;
  /** SpellAttributesEx6：bit 0x01 不显示冷却 */
  readonly attributesEx6: number;
  /** SpellAttributesEx7：bit 0x08 作弊法术（GM / 测试用，列表不可见） */
  readonly attributesEx7: number;
  readonly castingTimeIndex: number;
  readonly recoveryTime: number;
  readonly categoryRecoveryTime: number;
  readonly procChance: number;
  readonly procCharges: number;
  readonly baseLevel: number;
  readonly spellLevel: number;
  readonly maxLevel: number;
  readonly durationIndex: number;
  /** 法力 0 … 符文能量 6；生命值 = -2、弹药 = -1（客户端以 int 下标 powerTypes 表） */
  readonly powerType: number;
  readonly manaCost: number;
  readonly manaCostPerLevel: number;
  readonly manaPerSecond: number;
  readonly manaCostPct: number;
  readonly rangeIndex: number;
  readonly reagents: readonly { readonly itemId: number; readonly count: number }[];
  /** 施法工具（Totem_1 / Totem_2 的物品 ID，0 已过滤） */
  readonly toolItemIds: readonly number[];
  /** 装备限制：-1 不限；否则为 item_class + 子类 / 背包位掩码 */
  readonly equippedItemClass: number;
  readonly equippedSubClassMask: number;
  readonly equippedInvTypeMask: number;
  readonly effects: readonly SpellEffectSource[];
  readonly spellIconId: number;
  readonly nameZh: string;
  readonly rankZh: string;
  readonly descriptionZh: string;
  readonly auraDescriptionZh: string;
  /** StartRecoveryCategory：0 无 GCD，其余进对应类别的公共冷却 */
  readonly startRecoveryCategory: number;
  readonly startRecoveryTime: number;
  readonly maxTargetLevel: number;
  readonly maxTargets: number;
  /** 可叠加层数（描述文本 `$u`） */
  readonly stackAmount: number;
  readonly schoolMask: number;
  readonly descriptionVariablesId: number;
}

export interface SkillLineRow {
  readonly id: number;
  readonly categoryId: number;
  /** SkillLineCategory.dbc 的 zhCN 分类名（职业 / 专业 / 坐骑 …），未命中为空串 */
  readonly categoryNameZh: string;
  readonly nameZh: string;
  readonly descriptionZh: string;
  readonly iconId: number;
}

export interface SkillLineAbilityRow {
  readonly id: number;
  readonly skillLine: number;
  readonly spell: number;
  readonly classMask: number;
  readonly minSkillLineRank: number;
  readonly acquireMethod: number;
  readonly trivialHigh: number;
  readonly trivialLow: number;
}

export interface TalentRow {
  readonly id: number;
  readonly tabId: number;
  readonly tier: number;
  readonly column: number;
  readonly ranks: readonly number[];
  /** 首个非零的 PrereqTalent_* / PrereqRank_*（天赋树连线）；无前置为 null */
  readonly dependsOnTalentId: number | null;
  readonly dependsOnRank: number | null;
}

export interface SpellDbcTables {
  readonly spells: readonly SpellRow[];
  /** SpellIcon ID → 小写裸图标名（去掉 `Interface\Icons\`） */
  readonly icons: ReadonlyMap<number, string>;
  /** SpellCastTimes：`min` 为按等级插值后的施法时间下限 */
  readonly castTimes: ReadonlyMap<
    number,
    { readonly base: number; readonly perLevel: number; readonly min: number }
  >;
  readonly durations: ReadonlyMap<
    number,
    { readonly duration: number; readonly perLevel: number; readonly max: number }
  >;
  readonly radii: ReadonlyMap<number, { readonly radius: number; readonly max: number }>;
  /** SpellRange：`flags` 即 AoWoW 的 rangeType（1 近战 / 2 远程，远程的最小距离 +5 码） */
  readonly ranges: ReadonlyMap<
    number,
    {
      readonly min1: number;
      readonly max1: number;
      readonly min2: number;
      readonly max2: number;
      readonly flags: number;
      readonly nameZh: string;
      readonly shortZh: string;
    }
  >;
  readonly mechanics: ReadonlyMap<number, string>;
  readonly dispelTypes: ReadonlyMap<
    number,
    { readonly nameZh: string; readonly mask: number; readonly internalName: string }
  >;
  readonly difficulties: ReadonlyMap<number, readonly number[]>;
  readonly descriptionVariables: ReadonlyMap<number, string>;
  readonly skillLines: readonly SkillLineRow[];
  readonly skillLineAbilities: readonly SkillLineAbilityRow[];
  /** GlyphProperties：雕文 ID → 光环法术与槽位类型（GlyphSlotFlags 0 大型 / 1 小型） */
  readonly glyphs: ReadonlyMap<
    number,
    { readonly spellId: number; readonly typeFlags: number; readonly iconId: number }
  >;
  readonly talents: readonly TalentRow[];
  readonly talentTabs: ReadonlyMap<
    number,
    {
      readonly nameZh: string;
      readonly classMask: number;
      readonly iconId: number;
      readonly orderIndex: number;
      readonly backgroundFile: string;
    }
  >;
}

export interface SpellExtractionResult {
  readonly tables: SpellDbcTables;
  readonly dbcFingerprint: string;
  readonly sourceAnchor: string;
  /** Spell.dbc 行数 */
  readonly totalSourceCount: number;
}

const ICON_PREFIX = /^interface\\icons\\/i;

function readSpellRow(table: OpenedDbc['table'], row: number): SpellRow {
  const reagents: { itemId: number; count: number }[] = [];
  for (let slot = 0; slot < SPELL_REAGENT_SLOTS; slot++) {
    const itemId = table.uint32(row, SPELL_FIELDS.REAGENT_1 + slot);
    const count = table.uint32(row, SPELL_FIELDS.REAGENT_COUNT_1 + slot);
    if (itemId > 0 && count > 0) reagents.push({ itemId, count });
  }

  const effects: SpellEffectSource[] = [];
  for (let slot = 0; slot < SPELL_EFFECT_SLOTS; slot++) {
    effects.push({
      effect: table.uint32(row, SPELL_FIELDS.EFFECT_1 + slot),
      dieSides: table.int32(row, SPELL_FIELDS.EFFECT_DIE_SIDES_1 + slot),
      realPointsPerLevel: table.float(row, SPELL_FIELDS.EFFECT_REAL_POINTS_PER_LEVEL_1 + slot),
      basePoints: table.int32(row, SPELL_FIELDS.EFFECT_BASE_POINTS_1 + slot),
      mechanic: table.uint32(row, SPELL_FIELDS.EFFECT_MECHANIC_1 + slot),
      implicitTargetA: table.uint32(row, SPELL_FIELDS.IMPLICIT_TARGET_A_1 + slot),
      implicitTargetB: table.uint32(row, SPELL_FIELDS.IMPLICIT_TARGET_B_1 + slot),
      radiusIndex: table.uint32(row, SPELL_FIELDS.EFFECT_RADIUS_INDEX_1 + slot),
      aura: table.uint32(row, SPELL_FIELDS.EFFECT_AURA_1 + slot),
      auraPeriod: table.uint32(row, SPELL_FIELDS.EFFECT_AURA_PERIOD_1 + slot),
      amplitude: table.float(row, SPELL_FIELDS.EFFECT_AMPLITUDE_1 + slot),
      chainTargets: table.uint32(row, SPELL_FIELDS.EFFECT_CHAIN_TARGETS_1 + slot),
      itemType: table.uint32(row, SPELL_FIELDS.EFFECT_ITEM_TYPE_1 + slot),
      miscValue: table.int32(row, SPELL_FIELDS.EFFECT_MISC_VALUE_1 + slot),
      miscValueB: table.int32(row, SPELL_FIELDS.EFFECT_MISC_VALUE_B_1 + slot),
      triggerSpell: table.uint32(row, SPELL_FIELDS.EFFECT_TRIGGER_SPELL_1 + slot),
      pointsPerCombo: table.float(row, SPELL_FIELDS.EFFECT_POINTS_PER_COMBO_1 + slot),
      bonusCoefficient: table.float(row, SPELL_FIELDS.EFFECT_BONUS_COEFFICIENT_1 + slot),
    });
  }

  const toolItemIds: number[] = [];
  for (const field of [SPELL_FIELDS.TOTEM_1, SPELL_FIELDS.TOTEM_2]) {
    const itemId = table.uint32(row, field);
    if (itemId > 0) toolItemIds.push(itemId);
  }

  return {
    id: table.uint32(row, SPELL_FIELDS.ID),
    category: table.uint32(row, SPELL_FIELDS.CATEGORY),
    dispelType: table.uint32(row, SPELL_FIELDS.DISPEL_TYPE),
    mechanic: table.uint32(row, SPELL_FIELDS.MECHANIC),
    attributes: table.uint32(row, SPELL_FIELDS.ATTRIBUTES),
    attributesEx: table.uint32(row, SPELL_FIELDS.ATTRIBUTES_EX),
    attributesEx2: table.uint32(row, SPELL_FIELDS.ATTRIBUTES_EX_B),
    attributesEx3: table.uint32(row, SPELL_FIELDS.ATTRIBUTES_EX_C),
    attributesEx4: table.uint32(row, SPELL_FIELDS.ATTRIBUTES_EX_D),
    attributesEx5: table.uint32(row, SPELL_FIELDS.ATTRIBUTES_EX_E),
    attributesEx6: table.uint32(row, SPELL_FIELDS.ATTRIBUTES_EX_F),
    attributesEx7: table.uint32(row, SPELL_FIELDS.ATTRIBUTES_EX_G),
    castingTimeIndex: table.uint32(row, SPELL_FIELDS.CASTING_TIME_INDEX),
    recoveryTime: table.uint32(row, SPELL_FIELDS.RECOVERY_TIME),
    categoryRecoveryTime: table.uint32(row, SPELL_FIELDS.CATEGORY_RECOVERY_TIME),
    procChance: table.uint32(row, SPELL_FIELDS.PROC_CHANCE),
    procCharges: table.uint32(row, SPELL_FIELDS.PROC_CHARGES),
    baseLevel: table.uint32(row, SPELL_FIELDS.BASE_LEVEL),
    spellLevel: table.uint32(row, SPELL_FIELDS.SPELL_LEVEL),
    maxLevel: table.uint32(row, SPELL_FIELDS.MAX_LEVEL),
    durationIndex: table.uint32(row, SPELL_FIELDS.DURATION_INDEX),
    powerType: table.int32(row, SPELL_FIELDS.POWER_TYPE),
    manaCost: table.uint32(row, SPELL_FIELDS.MANA_COST),
    manaCostPerLevel: table.uint32(row, SPELL_FIELDS.MANA_COST_PER_LEVEL),
    manaPerSecond: table.uint32(row, SPELL_FIELDS.MANA_PER_SECOND),
    manaCostPct: table.uint32(row, SPELL_FIELDS.MANA_COST_PCT),
    rangeIndex: table.uint32(row, SPELL_FIELDS.RANGE_INDEX),
    reagents,
    toolItemIds,
    equippedItemClass: table.int32(row, SPELL_FIELDS.EQUIPPED_ITEM_CLASS),
    equippedSubClassMask: table.uint32(row, SPELL_FIELDS.EQUIPPED_ITEM_SUBCLASS),
    equippedInvTypeMask: table.uint32(row, SPELL_FIELDS.EQUIPPED_ITEM_INV_TYPES),
    effects,
    spellIconId: table.uint32(row, SPELL_FIELDS.SPELL_ICON_ID),
    nameZh: table.string(row, SPELL_FIELDS.NAME_ZH_CN).trim(),
    rankZh: table.string(row, SPELL_FIELDS.NAME_SUBTEXT_ZH_CN).trim(),
    descriptionZh: table.string(row, SPELL_FIELDS.DESCRIPTION_ZH_CN).trim(),
    auraDescriptionZh: table.string(row, SPELL_FIELDS.AURA_DESCRIPTION_ZH_CN).trim(),
    startRecoveryCategory: table.uint32(row, SPELL_FIELDS.START_RECOVERY_CATEGORY),
    startRecoveryTime: table.uint32(row, SPELL_FIELDS.START_RECOVERY_TIME),
    maxTargetLevel: table.uint32(row, SPELL_FIELDS.MAX_TARGET_LEVEL),
    maxTargets: table.uint32(row, SPELL_FIELDS.MAX_TARGETS),
    stackAmount: table.uint32(row, SPELL_FIELDS.STACK_AMOUNT),
    schoolMask: table.uint32(row, SPELL_FIELDS.SCHOOL_MASK),
    descriptionVariablesId: table.uint32(row, SPELL_FIELDS.DESCRIPTION_VARIABLES_ID),
  };
}

/**
 * 解析 Spell 及其关联 DBC 为纯内存表。纯函数：零数据库 / 零文件 I/O。
 * Spell.dbc 的 enUS 列全空，英文名无从取得，`name_en` 留空。
 */
export function parseSpellDbcTables(
  spell: OpenedDbc,
  spellIcon: OpenedDbc,
  castTimes: OpenedDbc,
  durations: OpenedDbc,
  radii: OpenedDbc,
  ranges: OpenedDbc,
  mechanics: OpenedDbc,
  dispelTypes: OpenedDbc,
  difficulties: OpenedDbc,
  descriptionVariables: OpenedDbc,
  skillLines: OpenedDbc,
  skillLineCategories: OpenedDbc,
  skillLineAbilities: OpenedDbc,
  glyphProperties: OpenedDbc,
  talents: OpenedDbc,
  talentTabs: OpenedDbc,
): SpellDbcTables {
  const spells: SpellRow[] = [];
  for (let row = 0; row < spell.table.rowCount; row++) {
    spells.push(readSpellRow(spell.table, row));
  }

  const icons = new Map<number, string>();
  for (let row = 0; row < spellIcon.table.rowCount; row++) {
    const raw = spellIcon.table.string(row, SPELL_ICON_FIELDS.TEXTURE_FILENAME).trim();
    if (!raw) continue;
    icons.set(
      spellIcon.table.uint32(row, SPELL_ICON_FIELDS.ID),
      raw.replace(ICON_PREFIX, '').toLowerCase(),
    );
  }

  const castTimeMap = new Map<number, { base: number; perLevel: number; min: number }>();
  for (let row = 0; row < castTimes.table.rowCount; row++) {
    castTimeMap.set(castTimes.table.uint32(row, SPELL_CAST_TIMES_FIELDS.ID), {
      base: castTimes.table.int32(row, SPELL_CAST_TIMES_FIELDS.BASE),
      perLevel: castTimes.table.int32(row, SPELL_CAST_TIMES_FIELDS.PER_LEVEL),
      min: castTimes.table.int32(row, SPELL_CAST_TIMES_FIELDS.MIN),
    });
  }

  const durationMap = new Map<number, { duration: number; perLevel: number; max: number }>();
  for (let row = 0; row < durations.table.rowCount; row++) {
    durationMap.set(durations.table.uint32(row, SPELL_DURATION_FIELDS.ID), {
      duration: durations.table.int32(row, SPELL_DURATION_FIELDS.DURATION),
      perLevel: durations.table.int32(row, SPELL_DURATION_FIELDS.DURATION_PER_LEVEL),
      max: durations.table.int32(row, SPELL_DURATION_FIELDS.MAX_DURATION),
    });
  }

  const radiusMap = new Map<number, { radius: number; max: number }>();
  for (let row = 0; row < radii.table.rowCount; row++) {
    radiusMap.set(radii.table.uint32(row, SPELL_RADIUS_FIELDS.ID), {
      radius: radii.table.float(row, SPELL_RADIUS_FIELDS.RADIUS),
      max: radii.table.float(row, SPELL_RADIUS_FIELDS.RADIUS_MAX),
    });
  }

  const rangeMap = new Map<
    number,
    {
      min1: number;
      max1: number;
      min2: number;
      max2: number;
      flags: number;
      nameZh: string;
      shortZh: string;
    }
  >();
  for (let row = 0; row < ranges.table.rowCount; row++) {
    rangeMap.set(ranges.table.uint32(row, SPELL_RANGE_FIELDS.ID), {
      min1: ranges.table.float(row, SPELL_RANGE_FIELDS.RANGE_MIN_1),
      max1: ranges.table.float(row, SPELL_RANGE_FIELDS.RANGE_MAX_1),
      min2: ranges.table.float(row, SPELL_RANGE_FIELDS.RANGE_MIN_2),
      max2: ranges.table.float(row, SPELL_RANGE_FIELDS.RANGE_MAX_2),
      flags: ranges.table.uint32(row, SPELL_RANGE_FIELDS.FLAGS),
      nameZh: ranges.table.string(row, SPELL_RANGE_FIELDS.DISPLAY_NAME_ZH_CN).trim(),
      shortZh: ranges.table.string(row, SPELL_RANGE_FIELDS.DISPLAY_NAME_SHORT_ZH_CN).trim(),
    });
  }

  const mechanicMap = new Map<number, string>();
  for (let row = 0; row < mechanics.table.rowCount; row++) {
    const name = mechanics.table.string(row, SPELL_MECHANIC_FIELDS.NAME_ZH_CN).trim();
    if (name) mechanicMap.set(mechanics.table.uint32(row, SPELL_MECHANIC_FIELDS.ID), name);
  }

  const dispelMap = new Map<number, { nameZh: string; mask: number; internalName: string }>();
  for (let row = 0; row < dispelTypes.table.rowCount; row++) {
    dispelMap.set(dispelTypes.table.uint32(row, SPELL_DISPEL_TYPE_FIELDS.ID), {
      nameZh: dispelTypes.table.string(row, SPELL_DISPEL_TYPE_FIELDS.NAME_ZH_CN).trim(),
      mask: dispelTypes.table.uint32(row, SPELL_DISPEL_TYPE_FIELDS.MASK),
      internalName: dispelTypes.table.string(row, SPELL_DISPEL_TYPE_FIELDS.INTERNAL_NAME).trim(),
    });
  }

  const difficultyMap = new Map<number, readonly number[]>();
  for (let row = 0; row < difficulties.table.rowCount; row++) {
    const ids: number[] = [];
    for (let slot = 0; slot < 4; slot++) {
      ids.push(
        difficulties.table.uint32(row, SPELL_DIFFICULTY_FIELDS.DIFFICULTY_SPELL_ID_1 + slot),
      );
    }
    difficultyMap.set(difficulties.table.uint32(row, SPELL_DIFFICULTY_FIELDS.ID), ids);
  }

  const variablesMap = new Map<number, string>();
  for (let row = 0; row < descriptionVariables.table.rowCount; row++) {
    const text = descriptionVariables.table
      .string(row, SPELL_DESCRIPTION_VARIABLES_FIELDS.VARIABLES)
      .trim();
    if (text) {
      variablesMap.set(
        descriptionVariables.table.uint32(row, SPELL_DESCRIPTION_VARIABLES_FIELDS.ID),
        text,
      );
    }
  }

  const skillCategoryNames = new Map<number, string>();
  for (let row = 0; row < skillLineCategories.table.rowCount; row++) {
    const name = skillLineCategories.table
      .string(row, SKILL_LINE_CATEGORY_FIELDS.NAME_ZH_CN)
      .trim();
    if (name) {
      skillCategoryNames.set(
        skillLineCategories.table.uint32(row, SKILL_LINE_CATEGORY_FIELDS.ID),
        name,
      );
    }
  }

  const skillLineRows: SkillLineRow[] = [];
  for (let row = 0; row < skillLines.table.rowCount; row++) {
    // CategoryID = -1 表示无分类（种族骑术等），必须按有符号读取供构建器判空
    const categoryId = skillLines.table.int32(row, SKILL_LINE_FIELDS.CATEGORY_ID);
    skillLineRows.push({
      id: skillLines.table.uint32(row, SKILL_LINE_FIELDS.ID),
      categoryId,
      categoryNameZh: skillCategoryNames.get(categoryId) ?? '',
      nameZh: skillLines.table.string(row, SKILL_LINE_FIELDS.DISPLAY_NAME_ZH_CN).trim(),
      descriptionZh: skillLines.table.string(row, SKILL_LINE_FIELDS.DESCRIPTION_ZH_CN).trim(),
      iconId: skillLines.table.uint32(row, SKILL_LINE_FIELDS.SPELL_ICON_ID),
    });
  }

  const abilityRows: SkillLineAbilityRow[] = [];
  for (let row = 0; row < skillLineAbilities.table.rowCount; row++) {
    abilityRows.push({
      id: skillLineAbilities.table.uint32(row, SKILL_LINE_ABILITY_FIELDS.ID),
      skillLine: skillLineAbilities.table.uint32(row, SKILL_LINE_ABILITY_FIELDS.SKILL_LINE),
      spell: skillLineAbilities.table.uint32(row, SKILL_LINE_ABILITY_FIELDS.SPELL),
      classMask: skillLineAbilities.table.uint32(row, SKILL_LINE_ABILITY_FIELDS.CLASS_MASK),
      minSkillLineRank: skillLineAbilities.table.uint32(
        row,
        SKILL_LINE_ABILITY_FIELDS.MIN_SKILL_LINE_RANK,
      ),
      acquireMethod: skillLineAbilities.table.uint32(row, SKILL_LINE_ABILITY_FIELDS.ACQUIRE_METHOD),
      trivialHigh: skillLineAbilities.table.uint32(
        row,
        SKILL_LINE_ABILITY_FIELDS.TRIVIAL_SKILL_LINE_RANK_HIGH,
      ),
      trivialLow: skillLineAbilities.table.uint32(
        row,
        SKILL_LINE_ABILITY_FIELDS.TRIVIAL_SKILL_LINE_RANK_LOW,
      ),
    });
  }

  const glyphMap = new Map<number, { spellId: number; typeFlags: number; iconId: number }>();
  for (let row = 0; row < glyphProperties.table.rowCount; row++) {
    const spellId = glyphProperties.table.uint32(row, GLYPH_PROPERTIES_FIELDS.SPELL_ID);
    if (spellId === 0) continue;
    glyphMap.set(glyphProperties.table.uint32(row, GLYPH_PROPERTIES_FIELDS.ID), {
      spellId,
      typeFlags: glyphProperties.table.uint32(row, GLYPH_PROPERTIES_FIELDS.GLYPH_SLOT_FLAGS),
      iconId: glyphProperties.table.uint32(row, GLYPH_PROPERTIES_FIELDS.SPELL_ICON_ID),
    });
  }

  const talentRows: TalentRow[] = [];
  for (let row = 0; row < talents.table.rowCount; row++) {
    const ranks: number[] = [];
    for (let slot = 0; slot < TALENT_RANK_SLOTS; slot++) {
      const rank = talents.table.uint32(row, TALENT_FIELDS.SPELL_RANK_1 + slot);
      if (rank > 0) ranks.push(rank);
    }
    let dependsOnTalentId: number | null = null;
    let dependsOnRank: number | null = null;
    for (let slot = 0; slot < 3; slot++) {
      const prereq = talents.table.uint32(row, TALENT_FIELDS.PREREQ_TALENT_1 + slot);
      if (prereq > 0) {
        dependsOnTalentId = prereq;
        dependsOnRank = talents.table.uint32(row, TALENT_FIELDS.PREREQ_RANK_1 + slot);
        break;
      }
    }
    talentRows.push({
      id: talents.table.uint32(row, TALENT_FIELDS.ID),
      tabId: talents.table.uint32(row, TALENT_FIELDS.TAB_ID),
      tier: talents.table.uint32(row, TALENT_FIELDS.TIER_ID),
      column: talents.table.uint32(row, TALENT_FIELDS.COLUMN_INDEX),
      ranks,
      dependsOnTalentId,
      dependsOnRank,
    });
  }

  const talentTabMap = new Map<
    number,
    {
      nameZh: string;
      classMask: number;
      iconId: number;
      orderIndex: number;
      backgroundFile: string;
    }
  >();
  for (let row = 0; row < talentTabs.table.rowCount; row++) {
    talentTabMap.set(talentTabs.table.uint32(row, TALENT_TAB_FIELDS.ID), {
      nameZh: talentTabs.table.string(row, TALENT_TAB_FIELDS.NAME_ZH_CN).trim(),
      classMask: talentTabs.table.uint32(row, TALENT_TAB_FIELDS.CLASS_MASK),
      iconId: talentTabs.table.uint32(row, TALENT_TAB_FIELDS.SPELL_ICON_ID),
      orderIndex: talentTabs.table.uint32(row, TALENT_TAB_FIELDS.ORDER_INDEX),
      backgroundFile: talentTabs.table.string(row, TALENT_TAB_FIELDS.BACKGROUND_FILE).trim(),
    });
  }

  return {
    spells,
    icons,
    castTimes: castTimeMap,
    durations: durationMap,
    radii: radiusMap,
    ranges: rangeMap,
    mechanics: mechanicMap,
    dispelTypes: dispelMap,
    difficulties: difficultyMap,
    descriptionVariables: variablesMap,
    skillLines: skillLineRows,
    skillLineAbilities: abilityRows,
    glyphs: glyphMap,
    talents: talentRows,
    talentTabs: talentTabMap,
  };
}

export async function extractSpellDbcTables(dbcSource: DbcSource): Promise<{
  readonly tables: SpellDbcTables;
  readonly dbcFingerprint: string;
  readonly totalSourceCount: number;
}> {
  const [
    spell,
    spellIcon,
    castTimes,
    durations,
    radii,
    ranges,
    mechanics,
    dispelTypes,
    difficulties,
    descriptionVariables,
    skillLines,
    skillLineCategories,
    skillLineAbilities,
    glyphProperties,
    talents,
    talentTabs,
  ] = await Promise.all([
    dbcSource.open(SPELL_LAYOUT),
    dbcSource.open(SPELL_ICON_LAYOUT),
    dbcSource.open(SPELL_CAST_TIMES_LAYOUT),
    dbcSource.open(SPELL_DURATION_LAYOUT),
    dbcSource.open(SPELL_RADIUS_LAYOUT),
    dbcSource.open(SPELL_RANGE_LAYOUT),
    dbcSource.open(SPELL_MECHANIC_LAYOUT),
    dbcSource.open(SPELL_DISPEL_TYPE_LAYOUT),
    dbcSource.open(SPELL_DIFFICULTY_LAYOUT),
    dbcSource.open(SPELL_DESCRIPTION_VARIABLES_LAYOUT),
    dbcSource.open(SKILL_LINE_LAYOUT),
    dbcSource.open(SKILL_LINE_CATEGORY_LAYOUT),
    dbcSource.open(SKILL_LINE_ABILITY_LAYOUT),
    dbcSource.open(GLYPH_PROPERTIES_LAYOUT),
    dbcSource.open(TALENT_LAYOUT),
    dbcSource.open(TALENT_TAB_LAYOUT),
  ]);

  // 指纹列宽 64：Spell 全量指纹 + 其余 15 个文件各自前 8 位再整体哈希
  const miscFingerprint = createHash('sha256')
    .update(
      [
        spellIcon,
        castTimes,
        durations,
        radii,
        ranges,
        mechanics,
        dispelTypes,
        difficulties,
        descriptionVariables,
        skillLines,
        skillLineCategories,
        skillLineAbilities,
        glyphProperties,
        talents,
        talentTabs,
      ]
        .map((opened) => `${opened.layout.name}=${opened.fingerprint.slice(0, 8)}`)
        .join(','),
    )
    .digest('hex')
    .slice(0, 24);

  return {
    tables: parseSpellDbcTables(
      spell,
      spellIcon,
      castTimes,
      durations,
      radii,
      ranges,
      mechanics,
      dispelTypes,
      difficulties,
      descriptionVariables,
      skillLines,
      skillLineCategories,
      skillLineAbilities,
      glyphProperties,
      talents,
      talentTabs,
    ),
    dbcFingerprint: `SP:${spell.fingerprint},misc:${miscFingerprint}`,
    totalSourceCount: spell.table.rowCount,
  };
}

export interface TrainerRow {
  readonly id: number;
  /** AC Trainer::Type：0 职业 / 1 坐骑 / 2 专业 / 3 宠物 */
  readonly type: number;
  /** 职业（Type 0）训练师 = 职业 ID（1–11）；本服其余类型全为 0 */
  readonly requirement: number;
  readonly greetingZh: string;
}

export interface TrainerSpellRow {
  readonly trainerId: number;
  readonly spellId: number;
  readonly moneyCost: number;
  readonly reqSkillLine: number;
  readonly reqSkillRank: number;
  readonly reqAbilities: readonly number[];
  readonly reqLevel: number;
}

export interface CreatureSpellRow {
  readonly creatureId: number;
  readonly spellId: number;
}

export interface ItemSpellRow {
  readonly itemId: number;
  readonly itemClass: number;
  readonly itemSubclass: number;
  readonly spellId: number;
  /** AC ItemSpelltriggerType：0 使用 / 1 装备 / 2 命中触发 / 4 灵魂石 / 5 无延迟使用 / 6 学习法术 */
  readonly trigger: number;
  /** 学会该法术所需技能（坐骑 = 骑术 762）及等级，用于判断坐骑类型与速度 */
  readonly requiredSkill: number;
  readonly requiredSkillRank: number;
  /** item_template.AllowableClass 位掩码（雕文职业归属），-1 不限 */
  readonly allowableClass: number;
}

export interface SpellWorldData {
  readonly trainers: readonly TrainerRow[];
  readonly trainerSpells: readonly TrainerSpellRow[];
  readonly defaultTrainers: readonly { readonly creatureId: number; readonly trainerId: number }[];
  readonly creatureSpells: readonly CreatureSpellRow[];
  readonly itemSpells: readonly ItemSpellRow[];
}

interface RawTrainerSqlRow extends RowDataPacket {
  Id: number;
  Type: number;
  Requirement: number;
  Greeting: string | null;
  GreetingZh: string | null;
}

interface RawTrainerSpellSqlRow extends RowDataPacket {
  TrainerId: number;
  SpellId: number;
  MoneyCost: number;
  ReqSkillLine: number;
  ReqSkillRank: number;
  ReqAbility1: number;
  ReqAbility2: number;
  ReqAbility3: number;
  ReqLevel: number;
}

interface RawDefaultTrainerSqlRow extends RowDataPacket {
  CreatureId: number;
  TrainerId: number;
}

interface RawCreatureSpellSqlRow extends RowDataPacket {
  CreatureID: number;
  Spell: number;
}

interface RawItemSpellSqlRow extends RowDataPacket {
  entry: number;
  class: number;
  subclass: number;
  spellid_1: number;
  spelltrigger_1: number;
  spellid_2: number;
  spelltrigger_2: number;
  spellid_3: number;
  spelltrigger_3: number;
  spellid_4: number;
  spelltrigger_4: number;
  spellid_5: number;
  spelltrigger_5: number;
  RequiredSkill: number;
  RequiredSkillRank: number;
  AllowableClass: number;
}

/**
 * 读取源库中与法术相关的表：trainer ⋈ trainer_spell ⋈ creature_default_trainer（AC 唯一加载的训练师口径，
 * `npc_trainer` 为遗留表不读取）、creature_template_spell、item_template 五个法术槽。
 */
export async function extractSpellWorldData(worldDb: WorldDbClient): Promise<SpellWorldData> {
  const [trainerRows, trainerSpellRows, defaultTrainerRows, creatureSpellRows, itemSpellRows] =
    await Promise.all([
      worldDb.query<RawTrainerSqlRow>(
        `SELECT t.Id, t.Type, t.Requirement, t.Greeting, l.Greeting_lang AS GreetingZh
           FROM trainer t
           LEFT JOIN trainer_locale l ON l.Id = t.Id AND l.locale = 'zhCN'
           ORDER BY t.Id ASC`,
      ),
      worldDb.query<RawTrainerSpellSqlRow>(
        `SELECT TrainerId, SpellId, MoneyCost, ReqSkillLine, ReqSkillRank,
                ReqAbility1, ReqAbility2, ReqAbility3, ReqLevel
           FROM trainer_spell ORDER BY TrainerId ASC, SpellId ASC`,
      ),
      worldDb.query<RawDefaultTrainerSqlRow>(
        'SELECT CreatureId, TrainerId FROM creature_default_trainer ORDER BY CreatureId ASC',
      ),
      worldDb.query<RawCreatureSpellSqlRow>(
        'SELECT CreatureID, Spell FROM creature_template_spell WHERE Spell > 0 ORDER BY CreatureID ASC, `Index` ASC',
      ),
      worldDb.query<RawItemSpellSqlRow>(
        `SELECT entry, class, subclass, RequiredSkill, RequiredSkillRank, AllowableClass,
                spellid_1, spelltrigger_1, spellid_2, spelltrigger_2, spellid_3, spelltrigger_3,
                spellid_4, spelltrigger_4, spellid_5, spelltrigger_5
           FROM item_template
           WHERE spellid_1 > 0 OR spellid_2 > 0 OR spellid_3 > 0 OR spellid_4 > 0 OR spellid_5 > 0
           ORDER BY entry ASC`,
      ),
    ]);

  const trainers: TrainerRow[] = trainerRows.map((row) => ({
    id: Number(row.Id),
    type: Number(row.Type),
    requirement: Number(row.Requirement),
    greetingZh: (row.GreetingZh ?? '').trim() || (row.Greeting ?? '').trim(),
  }));

  const trainerSpells: TrainerSpellRow[] = trainerSpellRows.map((row) => ({
    trainerId: Number(row.TrainerId),
    spellId: Number(row.SpellId),
    moneyCost: Number(row.MoneyCost),
    reqSkillLine: Number(row.ReqSkillLine),
    reqSkillRank: Number(row.ReqSkillRank),
    reqAbilities: [
      Number(row.ReqAbility1),
      Number(row.ReqAbility2),
      Number(row.ReqAbility3),
    ].filter((id) => id > 0),
    reqLevel: Number(row.ReqLevel),
  }));

  const itemSpells: ItemSpellRow[] = [];
  for (const row of itemSpellRows) {
    for (let slot = 1; slot <= ITEM_SPELL_SLOTS; slot++) {
      const spellId = Number(row[`spellid_${slot}`] ?? 0);
      if (spellId <= 0) continue;
      itemSpells.push({
        itemId: Number(row.entry),
        itemClass: Number(row.class),
        itemSubclass: Number(row.subclass),
        spellId,
        trigger: Number(row[`spelltrigger_${slot}`] ?? 0),
        requiredSkill: Number(row.RequiredSkill),
        requiredSkillRank: Number(row.RequiredSkillRank),
        allowableClass: Number(row.AllowableClass),
      });
    }
  }

  return {
    trainers,
    trainerSpells,
    defaultTrainers: defaultTrainerRows.map((row) => ({
      creatureId: Number(row.CreatureId),
      trainerId: Number(row.TrainerId),
    })),
    creatureSpells: creatureSpellRows.map((row) => ({
      creatureId: Number(row.CreatureID),
      spellId: Number(row.Spell),
    })),
    itemSpells,
  };
}
