import type {
  GlyphsTable,
  ItemSourcesTable,
  MountsTable,
  RecipeReagentsTable,
  RecipesTable,
  SearchIndexTable,
  SkillLinesTable,
  SpellRelationType,
  SpellRelationsTable,
  SpellsTable,
  TalentTabsTable,
  TalentsTable,
  TrainersTable,
} from '@acore-wowdb/db';
import { CU_FLAGS, itemSourceExtraSchema, spellDetailJsonSchema } from '@acore-wowdb/shared';

import type { LiveItemRef } from '../extractors/live.extractor.js';
import type {
  ItemSpellRow,
  SkillLineAbilityRow,
  SpellExtractionResult,
  SpellWorldData,
  TalentRow,
} from '../extractors/spell.extractor.js';
import { MAX_PLAYER_LEVEL } from '../parsers/quest-rewards.js';
import { parseSpellText } from '../parsers/spell-text.js';
import {
  AURAS_ITEM_CREATE,
  EFFECTS_ITEM_CREATE,
  SPELL_AURA_MOUNTED,
  SPELL_EFFECT_APPLY_AURA,
  SPELL_EFFECT_APPLY_GLYPH,
  SPELL_EFFECT_SUMMON,
  calculateAmountForCurrent,
  getEffectAmount,
  getItemCreateEffects,
  getTaughtSpells,
  getTriggeredSpells,
  hasInternalName,
  hidesCooldown,
  hidesRange,
  isChanneled,
  isHiddenSpell,
  isPassive,
  isTradeSkill,
  replacesAutoHit,
  requiresAmmo,
  resolveCastTimeMs,
  resolveCategoryFromSkillCategory,
  resolveCooldownMs,
  resolveDurationMs,
  resolveMountCreatureId,
  resolveMountSpeed,
  resolveMountType,
  resolveRecipeThresholds,
} from '../parsers/spell-values.js';

export type SpellRecord = SpellsTable;
export type MountRecord = MountsTable;
export type TrainerRecord = Omit<TrainersTable, 'id'>;
export type RecipeRecord = RecipesTable;
export type RecipeReagentRecord = RecipeReagentsTable;
export type GlyphRecord = GlyphsTable;
export type SkillLineRecord = SkillLinesTable;
export type TalentRecord = TalentsTable;
export type TalentTabRecord = TalentTabsTable;
export type SpellRelationRecord = Omit<SpellRelationsTable, 'id'>;
export type SpellSearchIndexRecord = SearchIndexTable;
export type SpellItemSourceRecord = Omit<ItemSourcesTable, 'id'>;

const NAME_MAX = 160;
const RANK_MAX = 64;
const ICON_MAX = 64;
const CATEGORY_NAME_MAX = 64;
const SUB_TEXT_MAX = 255;
const GREETING_MAX = 255;
const BACKGROUND_MAX = 64;

/** AC ItemSpelltriggerType::LEARN_SPELL：物品教会法术（配方书 / 缰绳 / 宠物笼） */
const ITEM_SPELL_TRIGGER_LEARN = 6;

export interface SpellBuildContext {
  /** 线上 wowdb_items（含 source_mask）：坐骑来源沿用缰绳物品已算好的获取途径 */
  readonly liveItems: ReadonlyMap<number, LiveItemRef>;
  readonly liveCreatureIds: ReadonlySet<number>;
}

export interface SpellBuildSkipped {
  readonly missingItemRefs: number;
  readonly missingCreatureRefs: number;
  readonly missingSpellRefs: number;
  readonly missingTrainerRefs: number;
}

export interface BuildSpellRecordsResult {
  readonly records: SpellRecord[];
  readonly mounts: MountRecord[];
  readonly trainers: TrainerRecord[];
  readonly recipes: RecipeRecord[];
  readonly recipeReagents: RecipeReagentRecord[];
  readonly glyphs: GlyphRecord[];
  readonly skillLines: SkillLineRecord[];
  readonly talents: TalentRecord[];
  readonly talentTabs: TalentTabRecord[];
  readonly relations: SpellRelationRecord[];
  readonly searchIndex: SpellSearchIndexRecord[];
  /** 配方产物 → wowdb_item_sources（source_type = craft） */
  readonly itemSourceRows: SpellItemSourceRecord[];
  readonly skipped: SpellBuildSkipped;
}

interface TalentEntry {
  readonly talent: TalentRow;
  /** 1 基等级序号 */
  readonly rank: number;
}

/**
 * 组装法术域全部表：wowdb_spells / mounts / trainers / recipes / recipe_reagents / glyphs / skill_lines /
 * talents / talent_tabs / spell_relations / search_index(spell + mount) / item_sources(craft)。
 * 数值口径与描述解析全部复用 parsers；关系与来源只保留线上已有实体（守卫要求外键命中）。
 * 纯函数：零数据库 / 零文件 I/O。
 */
export function buildSpellRecords(
  extraction: SpellExtractionResult,
  world: SpellWorldData,
  ctx: SpellBuildContext,
): BuildSpellRecordsResult {
  const { tables } = extraction;
  const records: SpellRecord[] = [];
  const mounts: MountRecord[] = [];
  const trainers: TrainerRecord[] = [];
  const recipes: RecipeRecord[] = [];
  const recipeReagents: RecipeReagentRecord[] = [];
  const glyphs: GlyphRecord[] = [];
  const skillLines: SkillLineRecord[] = [];
  const talents: TalentRecord[] = [];
  const talentTabs: TalentTabRecord[] = [];
  const relations: SpellRelationRecord[] = [];
  const searchIndex: SpellSearchIndexRecord[] = [];
  const itemSourceRows: SpellItemSourceRecord[] = [];
  const skipped: { -readonly [K in keyof SpellBuildSkipped]: SpellBuildSkipped[K] } = {
    missingItemRefs: 0,
    missingCreatureRefs: 0,
    missingSpellRefs: 0,
    missingTrainerRefs: 0,
  };

  const spellsById = new Map(tables.spells.map((spell) => [spell.id, spell] as const));

  const abilitiesBySpell = new Map<number, SkillLineAbilityRow[]>();
  for (const ability of tables.skillLineAbilities) {
    const list = abilitiesBySpell.get(ability.spell);
    if (list) list.push(ability);
    else abilitiesBySpell.set(ability.spell, [ability]);
  }
  const skillLineById = new Map(tables.skillLines.map((row) => [row.id, row] as const));

  /** 天赋等级法术 → 首个所属天赋（同一法术不会被两个天赋复用） */
  const talentBySpell = new Map<number, TalentEntry>();
  for (const talent of tables.talents) {
    talent.ranks.forEach((spellId, index) => {
      if (!talentBySpell.has(spellId)) talentBySpell.set(spellId, { talent, rank: index + 1 });
    });
  }

  /** GlyphProperties 所指的光环法术（携带雕文名与描述） */
  const glyphSpellIds = new Set<number>();
  for (const glyph of tables.glyphs.values()) glyphSpellIds.add(glyph.spellId);

  const itemSpellsBySpell = new Map<number, ItemSpellRow[]>();
  /** 带「学习法术」槽的物品：其余槽位是客户端占位噪声（spellid_1 = 483 / 55884 之类），不产生触发关系 */
  const itemsWithTeachSlot = new Set<number>();
  for (const row of world.itemSpells) {
    if (row.trigger === ITEM_SPELL_TRIGGER_LEARN) itemsWithTeachSlot.add(row.itemId);
    const list = itemSpellsBySpell.get(row.spellId);
    if (list) list.push(row);
    else itemSpellsBySpell.set(row.spellId, [row]);
  }

  /** 坐骑缰绳：优先取线上已有的「学习法术」物品，否则取施放该法术的物品（旧版职业坐骑号角） */
  const resolveMountItem = (spellId: number): ItemSpellRow | null => {
    const rows = (itemSpellsBySpell.get(spellId) ?? []).filter((row) =>
      ctx.liveItems.has(row.itemId),
    );
    const teach = rows.filter((row) => row.trigger === ITEM_SPELL_TRIGGER_LEARN);
    const pool = teach.length > 0 ? teach : rows;
    return pool.reduce<ItemSpellRow | null>(
      (best, row) => (best === null || row.itemId < best.itemId ? row : best),
      null,
    );
  };

  const relationKeys = new Set<string>();
  /** spell_id 不在本轮法术集内（--limit 裁剪掉的附属行）直接忽略；ref 不在线上则计入 skipped */
  const addRelation = (
    spellId: number,
    type: SpellRelationType,
    refId: number,
    refExists: boolean,
    missingKey: keyof SpellBuildSkipped,
    extra: SpellRelationsTable['extra_json'] = null,
  ): void => {
    if (!spellsById.has(spellId)) return;
    if (!refExists) {
      skipped[missingKey] += 1;
      return;
    }
    const key = `${spellId}:${type}:${refId}`;
    if (relationKeys.has(key)) return;
    relationKeys.add(key);
    relations.push({ spell_id: spellId, relation_type: type, ref_id: refId, extra_json: extra });
  };

  for (const spell of tables.spells) {
    const abilities = abilitiesBySpell.get(spell.id) ?? [];
    const firstAbility = abilities[0];
    const talentEntry = talentBySpell.get(spell.id);
    const mountCreatureId = resolveMountCreatureId(spell);
    const isMount = mountCreatureId !== null;
    const createEffects = getItemCreateEffects(spell);
    const isRecipe = isTradeSkill(spell) && createEffects.length > 0;
    const isGlyph = glyphSpellIds.has(spell.id);

    // 分类优先级：坐骑 > 天赋 > 雕文 > SkillLine 分类 > 专业配方 > 其他
    let categoryType = 0;
    if (isMount) categoryType = 8;
    else if (talentEntry) categoryType = 2;
    else if (isGlyph) categoryType = 9;
    else if (firstAbility) {
      categoryType = resolveCategoryFromSkillCategory(
        skillLineById.get(firstAbility.skillLine)?.categoryId ?? 0,
      );
    } else if (isTradeSkill(spell)) categoryType = 3;

    let classMask = 0;
    for (const ability of abilities) classMask |= ability.classMask;
    if (talentEntry) {
      classMask |= tables.talentTabs.get(talentEntry.talent.tabId)?.classMask ?? 0;
    }

    // 天赋 / 坐骑 / 配方 / 雕文多为客户端隐藏法术，但都是玩家可见的入口，必须豁免列表屏蔽
    const hidden = isHiddenSpell(spell) || hasInternalName(spell);
    const exempt = talentEntry !== undefined || isMount || isRecipe || isGlyph;
    const cuFlags = hidden && !exempt ? CU_FLAGS.EXCLUDE_FOR_LISTVIEW : 0;

    const nameZh = (spell.nameZh || `法术 #${spell.id}`).slice(0, NAME_MAX);
    const icon = (tables.icons.get(spell.spellIconId) ?? '').slice(0, ICON_MAX);
    const spellLevel = Math.min(spell.spellLevel, MAX_PLAYER_LEVEL);
    const textContext = { spell, tables, spellsById };
    const descriptionParsed = spell.descriptionZh
      ? parseSpellText(spell.descriptionZh, textContext)
      : '';
    const auraParsed = spell.auraDescriptionZh
      ? parseSpellText(spell.auraDescriptionZh, textContext)
      : '';

    const durationMs = Math.max(0, resolveDurationMs(spell, tables));
    const castTimeMs = Math.max(0, resolveCastTimeMs(spell, tables));
    const cooldownMs = Math.max(0, resolveCooldownMs(spell));
    const rangeRow = tables.ranges.get(spell.rangeIndex);
    const rangeHidden = hidesRange(spell);

    const effects = spell.effects.flatMap((effect, index) => {
      if (effect.effect === 0 && effect.aura === 0) return [];
      const amount = calculateAmountForCurrent(spell, index + 1);
      const base = getEffectAmount(effect);
      const summonsCreature =
        effect.effect === SPELL_EFFECT_SUMMON ||
        (effect.effect === SPELL_EFFECT_APPLY_AURA && effect.aura === SPELL_AURA_MOUNTED);
      return [
        {
          index: index + 1,
          effect: effect.effect,
          aura: effect.aura,
          mechanic: effect.mechanic,
          min: amount.min,
          max: amount.max,
          baseMin: base.min,
          baseMax: base.max,
          perLevel: effect.realPointsPerLevel,
          ticks:
            effect.auraPeriod > 0 && durationMs > 0
              ? Math.trunc(durationMs / effect.auraPeriod)
              : 0,
          radiusYards: Math.max(0, tables.radii.get(effect.radiusIndex)?.max ?? 0),
          auraPeriodMs: effect.auraPeriod,
          amplitude: effect.amplitude,
          chainTargets: effect.chainTargets,
          itemId:
            EFFECTS_ITEM_CREATE.has(effect.effect) || AURAS_ITEM_CREATE.has(effect.aura)
              ? effect.itemType
              : 0,
          creatureId: summonsCreature ? Math.max(0, effect.miscValue) : 0,
          miscValue: effect.miscValue,
          miscValueB: effect.miscValueB,
          triggerSpellId: effect.triggerSpell,
          pointsPerCombo: effect.pointsPerCombo,
          bonusCoefficient: effect.bonusCoefficient,
        },
      ];
    });

    const detail = spellDetailJsonSchema.parse({
      powerType: spell.powerType,
      powerCost: spell.manaCost,
      powerCostPct: spell.manaCostPct,
      powerCostPerLevel: spell.manaCostPerLevel,
      powerPerSecond: spell.manaPerSecond,
      range: rangeRow
        ? {
            minHostile: Math.max(0, rangeRow.min1),
            maxHostile: Math.max(0, rangeRow.max1),
            maxFriend: Math.max(0, rangeRow.max2),
            flags: rangeRow.flags,
            nameZh: rangeRow.nameZh,
          }
        : null,
      attributes: [
        spell.attributes,
        spell.attributesEx,
        spell.attributesEx2,
        spell.attributesEx3,
        spell.attributesEx4,
        spell.attributesEx5,
        spell.attributesEx6,
        spell.attributesEx7,
      ],
      gcdMs: spell.startRecoveryTime,
      gcdCategory: spell.startRecoveryCategory,
      recoveryTimeMs: spell.recoveryTime,
      categoryRecoveryTimeMs: spell.categoryRecoveryTime,
      baseLevel: spell.baseLevel,
      maxLevel: spell.maxLevel,
      maxTargets: spell.maxTargets,
      maxTargetLevel: spell.maxTargetLevel,
      stackAmount: spell.stackAmount,
      procChance: spell.procChance,
      procCharges: spell.procCharges,
      equippedItemClass: spell.equippedItemClass,
      equippedSubClassMask: spell.equippedSubClassMask,
      equippedInvTypeMask: spell.equippedInvTypeMask,
      reagents: spell.reagents.map((reagent) => ({
        itemId: reagent.itemId,
        count: reagent.count,
      })),
      toolItemIds: [...spell.toolItemIds],
      passive: isPassive(spell),
      channeled: isChanneled(spell),
      requiresAmmo: requiresAmmo(spell),
      replacesAutoHit: replacesAutoHit(spell),
      hidesRange: rangeHidden,
      hidesCooldown: hidesCooldown(spell),
      talent: talentEntry
        ? {
            tabId: talentEntry.talent.tabId,
            tier: talentEntry.talent.tier,
            column: talentEntry.talent.column,
            maxRank: talentEntry.talent.ranks.length,
          }
        : null,
      effects,
    });

    records.push({
      id: spell.id,
      name_zh: nameZh,
      name_en: '',
      rank_zh: spell.rankZh.slice(0, RANK_MAX),
      description_raw_zh: spell.descriptionZh || null,
      description_parsed_zh: descriptionParsed || null,
      aura_parsed_zh: auraParsed || null,
      icon,
      category_type: categoryType,
      school_mask: spell.schoolMask,
      mechanic: spell.mechanic,
      dispel_type: spell.dispelType,
      spell_level: spellLevel,
      class_mask: classMask,
      skill_line_id: firstAbility?.skillLine ?? 0,
      cast_time_ms: castTimeMs,
      cooldown_ms: cooldownMs,
      duration_ms: durationMs,
      range_max: !rangeHidden && rangeRow && rangeRow.max1 > 0 ? rangeRow.max1 : null,
      is_mount: isMount ? 1 : 0,
      cu_flags: cuFlags,
      detail_json: detail,
    });

    searchIndex.push({
      entity_type: 'spell',
      entity_id: spell.id,
      name_zh: nameZh,
      name_en: '',
      sub_text_zh: spell.rankZh.slice(0, SUB_TEXT_MAX),
      icon,
      quality: -1,
      item_level: spellLevel,
      req_level: 0,
      cu_flags: cuFlags,
      popularity: cuFlags !== 0 ? 0 : 40 + spellLevel + (descriptionParsed ? 10 : 0),
    });

    if (isMount && mountCreatureId !== null) {
      const item = resolveMountItem(spell.id);
      const itemSkill = item
        ? { requiredSkill: item.requiredSkill, requiredSkillRank: item.requiredSkillRank }
        : null;
      const mountType = resolveMountType(itemSkill);
      const speed = resolveMountSpeed(mountType, itemSkill);
      const creatureId = ctx.liveCreatureIds.has(mountCreatureId) ? mountCreatureId : null;
      if (creatureId === null) skipped.missingCreatureRefs += 1;
      // 无缰绳物品的坐骑（成就 / 任务奖励）无从判断阵营、来源与骑术档位，列表屏蔽但直达可见
      const mountCuFlags = item === null ? CU_FLAGS.EXCLUDE_FOR_LISTVIEW : 0;
      mounts.push({
        spell_id: spell.id,
        item_id: item?.itemId ?? null,
        creature_id: creatureId,
        name_zh: nameZh,
        name_en: '',
        icon,
        mount_type: mountType,
        source_mask: (item ? ctx.liveItems.get(item.itemId)?.sourceMask : 0) ?? 0,
        speed_ground: mountType === 'ground' ? speed : 0,
        speed_flying: mountType === 'flying' ? speed : 0,
        cu_flags: mountCuFlags,
        detail_json: null,
      });
      searchIndex.push({
        entity_type: 'mount',
        entity_id: spell.id,
        name_zh: nameZh,
        name_en: '',
        sub_text_zh: '',
        icon,
        quality: -1,
        item_level: 0,
        req_level: 0,
        cu_flags: mountCuFlags,
        popularity: mountCuFlags !== 0 ? 0 : 60,
      });
    }

    if (isRecipe) {
      const productEffect = spell.effects[createEffects[0]! - 1]!;
      const productItemId = productEffect.itemType;
      if (!ctx.liveItems.has(productItemId)) {
        skipped.missingItemRefs += 1;
      } else {
        const learn = firstAbility?.minSkillLineRank ?? 0;
        const thresholds = resolveRecipeThresholds(
          learn,
          firstAbility?.trivialLow ?? 0,
          firstAbility?.trivialHigh ?? 0,
        );
        // 材料只保留线上已有物品：反查表与 reagents_json 都要求能联表补名
        const reagentCounts = new Map<number, number>();
        for (const reagent of spell.reagents) {
          if (!ctx.liveItems.has(reagent.itemId)) {
            skipped.missingItemRefs += 1;
            continue;
          }
          reagentCounts.set(
            reagent.itemId,
            (reagentCounts.get(reagent.itemId) ?? 0) + reagent.count,
          );
        }
        recipes.push({
          spell_id: spell.id,
          skill_line_id: firstAbility?.skillLine ?? 0,
          product_item_id: productItemId,
          // DBC 的 BasePoints 是 0 基：熔炼青铜 bp=1 → 产出 2 块
          product_count: Math.max(1, productEffect.basePoints + 1),
          req_skill_value: learn,
          orange_level: thresholds.orange,
          yellow_level: thresholds.yellow,
          green_level: thresholds.green,
          gray_level: thresholds.gray,
          reagents_json: [...reagentCounts].map(([itemId, count]) => ({ itemId, count })),
        });
        for (const [itemId, count] of reagentCounts) {
          recipeReagents.push({
            reagent_item_id: itemId,
            recipe_spell_id: spell.id,
            reagent_count: count,
          });
        }

        const extraJson = itemSourceExtraSchema.parse({
          refNameZh: nameZh,
          refNameEn: '',
          refLevel: learn,
        });
        const sourced = new Set<number>();
        for (const effectIndex of createEffects) {
          const product = spell.effects[effectIndex - 1]!.itemType;
          if (sourced.has(product) || !ctx.liveItems.has(product)) continue;
          sourced.add(product);
          itemSourceRows.push({
            item_id: product,
            source_type: 'craft',
            ref_type: 'spell',
            ref_id: spell.id,
            difficulty_tag: '',
            zone_id: null,
            drop_chance: null,
            extra_json: extraJson,
          });
        }
      }
    }

    for (const triggered of getTriggeredSpells(spell)) {
      addRelation(
        spell.id,
        'trigger',
        triggered.spellId,
        spellsById.has(triggered.spellId),
        'missingSpellRefs',
      );
    }
    for (const taught of getTaughtSpells(spell)) {
      addRelation(
        spell.id,
        'teach',
        taught.spellId,
        spellsById.has(taught.spellId),
        'missingSpellRefs',
      );
    }
    // 天赋树不存在的天赋不入 wowdb_talents，关系也不能悬空指向它
    if (talentEntry && tables.talentTabs.has(talentEntry.talent.tabId)) {
      addRelation(spell.id, 'talent', talentEntry.talent.id, true, 'missingSpellRefs', {
        rank: talentEntry.rank,
      });
    }
  }

  for (const row of world.itemSpells) {
    if (row.trigger === ITEM_SPELL_TRIGGER_LEARN) {
      addRelation(
        row.spellId,
        'item_teach',
        row.itemId,
        ctx.liveItems.has(row.itemId),
        'missingItemRefs',
      );
    } else if (!itemsWithTeachSlot.has(row.itemId)) {
      addRelation(
        row.spellId,
        'item_trigger',
        row.itemId,
        ctx.liveItems.has(row.itemId),
        'missingItemRefs',
        { trigger: row.trigger },
      );
    }
  }

  for (const row of world.creatureSpells) {
    addRelation(
      row.spellId,
      'npc_cast',
      row.creatureId,
      ctx.liveCreatureIds.has(row.creatureId),
      'missingCreatureRefs',
    );
  }

  const trainerById = new Map(world.trainers.map((trainer) => [trainer.id, trainer] as const));
  const trainerSpellsByTrainer = new Map<number, (typeof world.trainerSpells)[number][]>();
  for (const row of world.trainerSpells) {
    const list = trainerSpellsByTrainer.get(row.trainerId);
    if (list) list.push(row);
    else trainerSpellsByTrainer.set(row.trainerId, [row]);
  }
  const trainerKeys = new Set<string>();
  for (const link of world.defaultTrainers) {
    const trainer = trainerById.get(link.trainerId);
    if (!trainer) {
      skipped.missingTrainerRefs += 1;
      continue;
    }
    if (!ctx.liveCreatureIds.has(link.creatureId)) {
      skipped.missingCreatureRefs += 1;
      continue;
    }
    for (const row of trainerSpellsByTrainer.get(link.trainerId) ?? []) {
      if (!spellsById.has(row.spellId)) continue;
      const key = `${link.creatureId}:${row.spellId}`;
      if (trainerKeys.has(key)) continue;
      trainerKeys.add(key);
      trainers.push({
        creature_id: link.creatureId,
        trainer_type: trainer.type,
        requirement: trainer.requirement,
        spell_id: row.spellId,
        spell_cost: row.moneyCost,
        req_skill_id: row.reqSkillLine,
        req_skill_value: row.reqSkillRank,
        req_level: row.reqLevel,
        req_abilities_json: [...row.reqAbilities],
        greeting_zh: trainer.greetingZh.slice(0, GREETING_MAX),
      });
    }
  }

  /** 雕文物品：物品「使用」法术的效果 74（Apply Glyph）的 MiscValue 指向 GlyphProperties ID */
  const applySpellsByGlyph = new Map<number, number[]>();
  for (const spell of tables.spells) {
    for (const effect of spell.effects) {
      if (effect.effect !== SPELL_EFFECT_APPLY_GLYPH || effect.miscValue <= 0) continue;
      const list = applySpellsByGlyph.get(effect.miscValue);
      if (list) list.push(spell.id);
      else applySpellsByGlyph.set(effect.miscValue, [spell.id]);
    }
  }
  for (const [glyphId, glyph] of tables.glyphs) {
    const appliedSpell = spellsById.get(glyph.spellId);
    if (!appliedSpell) continue;
    let item: ItemSpellRow | null = null;
    for (const applySpellId of applySpellsByGlyph.get(glyphId) ?? []) {
      for (const row of itemSpellsBySpell.get(applySpellId) ?? []) {
        if (!ctx.liveItems.has(row.itemId)) continue;
        if (item === null || row.itemId < item.itemId) item = row;
      }
    }
    const description = appliedSpell.descriptionZh
      ? parseSpellText(appliedSpell.descriptionZh, {
          spell: appliedSpell,
          tables,
          spellsById,
        })
      : '';
    glyphs.push({
      id: glyphId,
      spell_id: glyph.spellId,
      item_id: item?.itemId ?? null,
      class_mask: item && item.allowableClass > 0 ? item.allowableClass : 0,
      glyph_type: glyph.typeFlags,
      name_zh: (appliedSpell.nameZh || `雕文 #${glyphId}`).slice(0, NAME_MAX),
      description_parsed_zh: description || null,
      icon: (tables.icons.get(glyph.iconId) ?? '').slice(0, ICON_MAX),
    });
  }

  for (const row of tables.skillLines) {
    skillLines.push({
      id: row.id,
      category_id: row.categoryId >= 0 ? row.categoryId : null,
      category_name_zh: row.categoryNameZh.slice(0, CATEGORY_NAME_MAX),
      category_name_en: '',
      name_zh: (row.nameZh || `技能 #${row.id}`).slice(0, NAME_MAX),
      name_en: '',
      description_zh: row.descriptionZh || null,
      icon: (tables.icons.get(row.iconId) ?? '').slice(0, ICON_MAX),
    });
  }

  for (const [id, tab] of tables.talentTabs) {
    talentTabs.push({
      id,
      class_mask: tab.classMask,
      tab_index: Math.min(Math.max(0, tab.orderIndex), 255),
      name_zh: (tab.nameZh || `天赋树 #${id}`).slice(0, NAME_MAX),
      name_en: '',
      icon: (tables.icons.get(tab.iconId) ?? '').slice(0, ICON_MAX),
      background_file: tab.backgroundFile.slice(0, BACKGROUND_MAX),
    });
  }

  for (const talent of tables.talents) {
    if (!tables.talentTabs.has(talent.tabId)) continue;
    talents.push({
      id: talent.id,
      tab_id: talent.tabId,
      row_index: talent.tier,
      col_index: talent.column,
      rank_spell_ids_json: [...talent.ranks],
      depends_on_talent_id: talent.dependsOnTalentId,
      depends_on_rank: talent.dependsOnRank,
    });
  }

  records.sort((a, b) => a.id - b.id);
  mounts.sort((a, b) => a.spell_id - b.spell_id);
  trainers.sort((a, b) => a.creature_id - b.creature_id || a.spell_id - b.spell_id);
  recipes.sort((a, b) => a.spell_id - b.spell_id);
  recipeReagents.sort(
    (a, b) => a.recipe_spell_id - b.recipe_spell_id || a.reagent_item_id - b.reagent_item_id,
  );
  glyphs.sort((a, b) => a.id - b.id);
  skillLines.sort((a, b) => a.id - b.id);
  talents.sort((a, b) => a.id - b.id);
  talentTabs.sort((a, b) => a.id - b.id);
  relations.sort(
    (a, b) =>
      a.spell_id - b.spell_id ||
      a.relation_type.localeCompare(b.relation_type) ||
      a.ref_id - b.ref_id,
  );
  searchIndex.sort(
    (a, b) => a.entity_type.localeCompare(b.entity_type) || a.entity_id - b.entity_id,
  );
  itemSourceRows.sort((a, b) => a.item_id - b.item_id || a.ref_id - b.ref_id);

  return {
    records,
    mounts,
    trainers,
    recipes,
    recipeReagents,
    glyphs,
    skillLines,
    talents,
    talentTabs,
    relations,
    searchIndex,
    itemSourceRows,
    skipped,
  };
}
