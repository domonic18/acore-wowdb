import {
  CREATURE_RANK_COLORS,
  DAMAGE_TYPE_NAMES_ZH,
  PLAYER_CLASS_COLORS,
  PLAYER_CLASS_MASK_NAMES_ZH,
  POSITIVE_ID_PATTERN,
  QUEST_SIDE_NAMES_ZH,
  QUEST_SPECIAL_FLAGS,
  QUALITY_COLORS,
  REACTION_NAMES_ZH,
  buildEntityUrl,
  classIdMask,
  classIdsOfMask,
  formatMoney,
  formatRatingPercent,
  formatSpellCastTime,
  formatSpellPowerCost,
  formatSpellRange,
  formatSpellTime,
  getAllowableRaceLabels,
  getBondingName,
  getCreatureRankName,
  getGameObjectTypeName,
  getItemSlotAndType,
  getItemSubText,
  getNpcFlagLabels,
  getReputationRankName,
  getStatTypeName,
  tooltipEntityTypeSchema,
  type ItemDetail,
  type ItemQuality,
  type ItemSetDetail,
  type ItemSpellSlot,
  type Locale,
  type NpcDetail,
  type ObjectDetail,
  type QuestDetail,
  type Reaction,
  type SpellDetail,
  type TooltipBatchSummary,
  type TooltipEntityType,
  type TooltipLine,
  type TooltipLinePart,
  type TooltipPayload,
  type TooltipSocketColor,
} from '@acore-wowdb/shared';

import { assetBaseUrl } from '../config/env.js';
import { AppError } from '../errors/app-error.js';
import { findFactionDetailRow } from '../repositories/faction.repo.js';
import {
  findItemSetById,
  findItemSetContainingItem,
  toItemSetDetail,
} from '../repositories/item-set.repo.js';
import { findSkillLineById } from '../repositories/skill.repo.js';
import {
  findEnchantRefs,
  findTooltipBatchSummaries,
  findTooltipGemRefs,
  findTooltipSpellRefs,
  type ParsedTooltipKey,
  type TooltipEnchantRef,
  type TooltipGemRef,
  type TooltipSpellRef,
} from '../repositories/tooltip.repo.js';
import { LruCache, getDataVersion, getOrSetCached } from './cache.service.js';
import { getItemDetail } from './item.service.js';
import { getNpcDetail } from './npc.service.js';
import { getObjectDetail } from './object.service.js';
import { getQuestDetail } from './quest.service.js';
import { getSpellDetail } from './spell.service.js';
import { getSystemConfig } from './system-config.service.js';

export const TOOLTIP_BATCH_MAX_KEYS = 50;
export const TOOLTIP_DYNAMIC_LRU_LIMIT = 500;

/** Tooltip 协议（含 /embed/power.js）当前只输出中文；多语言接入时改为按请求 lang 取值 */
const LOCALE: Locale = 'zh-CN';

const COLOR_WHITE = '#ffffff';
const COLOR_GOLD = '#ffd100';
const COLOR_GREEN = '#1eff00';
const COLOR_GRAY = '#9d9d9d';
const COLOR_RED = '#ff2020';
const COLOR_SET_PIECE = '#ffff98';

/** 反应行着色：任一侧敌对即红，否则任一侧友善即绿 */
function reactionLineColor(alliance: Reaction, horde: Reaction): string {
  if (alliance === 'hostile' || horde === 'hostile') return COLOR_RED;
  if (alliance === 'friendly' || horde === 'friendly') return COLOR_GREEN;
  return COLOR_WHITE;
}

/** 3.3.5a 主属性（白字直接展示 +N 属性名），其余属性走绿字「装备：…」 */
const PRIMARY_STAT_TYPES = new Set([0, 1, 3, 4, 5, 6, 7]);
const REGEN_STAT_TYPES = new Set([43, 46]);

/** ItemSocketColor 位 → 行首插槽图标键 */
const SOCKET_COLOR_KEYS: Readonly<Record<number, TooltipSocketColor>> = {
  1: 'meta',
  2: 'red',
  4: 'yellow',
  8: 'blue',
};

const SOCKET_COLOR_NAMES_ZH: Readonly<Record<number, string>> = {
  1: '多彩插槽',
  2: '红色插槽',
  4: '黄色插槽',
  8: '蓝色插槽',
};

const SPELL_TRIGGER_PREFIX_ZH: Readonly<Record<number, string>> = {
  0: '使用',
  1: '装备',
  2: '击中时可能',
  4: '灵魂石',
  5: '使用',
  6: '学习',
};

/** item_template.Flags 0x80000：唯一装备（同类的这一件只能佩戴一件） */
const ITEM_FLAG_UNIQUE_EQUIPPED = 0x80000;

/** 物品法术槽里「使用」类触发（On Use / On Use no delay），才补充充能与冷却 */
const USE_SPELL_TRIGGERS = new Set([0, 5]);

export interface TooltipDynamicParams {
  readonly ench?: number;
  readonly gems?: readonly number[];
  readonly pcs?: readonly number[];
}

const dynamicTooltipLru = new LruCache<string, TooltipPayload>(TOOLTIP_DYNAMIC_LRU_LIMIT);

function hasDynamicParams(params?: TooltipDynamicParams): boolean {
  if (!params) return false;
  return (
    params.ench !== undefined ||
    (params.gems !== undefined && params.gems.length > 0) ||
    (params.pcs !== undefined && params.pcs.length > 0)
  );
}

function normalizeDynamicKey(
  version: string,
  type: TooltipEntityType,
  id: number,
  params: TooltipDynamicParams,
): string {
  const parts: string[] = [];
  if (params.ench !== undefined) parts.push(`ench=${params.ench}`);
  if (params.gems && params.gems.length > 0) parts.push(`gems=${params.gems.join(':')}`);
  if (params.pcs && params.pcs.length > 0) {
    const sortedPcs = [...new Set(params.pcs)].sort((a, b) => a - b);
    parts.push(`pcs=${sortedPcs.join(':')}`);
  }
  return `${version}:${type}:${id}?${parts.join('&')}`;
}

function formatSignedStat(value: number, name: string): string {
  return value >= 0 ? `+${value} ${name}` : `${value} ${name}`;
}

function formatEquipStatLine(statType: number, value: number, name: string): string {
  if (REGEN_STAT_TYPES.has(statType)) {
    return `装备：${name} ${value} 点。`;
  }
  if (value < 0) {
    return `装备：使你的${name}降低 ${Math.abs(value)} 点。`;
  }
  return `装备：使你的${name}提高 ${value} 点。`;
}

/** 物品 Tooltip 拼装所需的外部引用：loadItemTooltipContext 一次批量拉齐，builder 保持纯函数 */
export interface ItemTooltipContext {
  readonly spells: ReadonlyMap<number, TooltipSpellRef>;
  readonly enchants: ReadonlyMap<number, TooltipEnchantRef>;
  readonly gems: ReadonlyMap<number, TooltipGemRef>;
  readonly itemSet: ItemSetDetail | null;
  readonly skillNameZh: string | null;
  readonly factionNameZh: string | null;
}

const EMPTY_ITEM_TOOLTIP_CONTEXT: ItemTooltipContext = {
  spells: new Map(),
  enchants: new Map(),
  gems: new Map(),
  itemSet: null,
  skillNameZh: null,
  factionNameZh: null,
};

/** 无引用上下文：所有占位回退到「法术 #id / 套装 #id」，供单测与不需要外部名称的场景 */
export function emptyItemTooltipContext(): ItemTooltipContext {
  return EMPTY_ITEM_TOOLTIP_CONTEXT;
}

/** 套装归属：物品行 item_set_id 优先，为空或行缺失时按 ItemSet.dbc 部件清单反查 */
async function loadItemSetForTooltip(item: ItemDetail): Promise<ItemSetDetail | null> {
  const row =
    (item.itemSetId !== null ? await findItemSetById(item.itemSetId) : null) ??
    (await findItemSetContainingItem(item.id));
  return row ? toItemSetDetail(row) : null;
}

export async function loadItemTooltipContext(
  item: ItemDetail,
  params?: TooltipDynamicParams,
): Promise<ItemTooltipContext> {
  const { detail } = item;
  const spellIds = new Set<number>();
  for (const slot of detail.spells) {
    if (slot.id > 0) spellIds.add(slot.id);
  }
  if (detail.requiredSpellId > 0) spellIds.add(detail.requiredSpellId);
  const enchantIds = new Set<number>();
  if (detail.socketBonusSpellId > 0) enchantIds.add(detail.socketBonusSpellId);
  if (params?.ench !== undefined && params.ench > 0) enchantIds.add(params.ench);
  const gemIds = [...new Set((params?.gems ?? []).filter((id) => id > 0))];

  const [spells, enchants, gems, itemSet, skillRow, factionRow] = await Promise.all([
    findTooltipSpellRefs([...spellIds]),
    findEnchantRefs([...enchantIds]),
    findTooltipGemRefs(gemIds),
    loadItemSetForTooltip(item),
    detail.requiredSkillId > 0 ? findSkillLineById(detail.requiredSkillId) : Promise.resolve(null),
    detail.requiredReputationFaction > 0
      ? findFactionDetailRow(detail.requiredReputationFaction)
      : Promise.resolve(null),
  ]);

  return {
    spells,
    enchants,
    gems,
    itemSet,
    skillNameZh: skillRow?.name_zh ?? null,
    factionNameZh: factionRow?.name_zh ?? null,
  };
}

function qualityColorOf(quality: number): string {
  return QUALITY_COLORS[quality as ItemQuality] ?? COLOR_WHITE;
}

/** 「职业：」行：受限职业按客户端职业色逐段着色；不限职业返回 null */
function buildClassLine(mask: number): TooltipLine | null {
  const classIds = classIdsOfMask(mask);
  if (classIds.length === 0) return null;
  const parts: TooltipLinePart[] = [{ text: '职业：' }];
  for (const classId of classIds) {
    if (parts.length > 1) parts.push({ text: '、' });
    parts.push({
      text: PLAYER_CLASS_MASK_NAMES_ZH[classIdMask(classId)] ?? '',
      color: PLAYER_CLASS_COLORS[classId],
    });
  }
  return { text: parts.map((part) => part.text).join(''), color: COLOR_WHITE, parts };
}

/** 法术槽文案：描述缺失回退法术名，再缺回退「法术 #id」；使用类补充充能 / 冷却，PPM 触发补充每分钟次数 */
function buildItemSpellLineText(spell: ItemSpellSlot, ctx: ItemTooltipContext): string {
  const prefix = SPELL_TRIGGER_PREFIX_ZH[spell.trigger] ?? '效果';
  const ref = ctx.spells.get(spell.id);
  const body = ref?.descriptionParsedZh || ref?.nameZh || `法术 #${spell.id}`;
  const suffixes: string[] = [];
  if (USE_SPELL_TRIGGERS.has(spell.trigger)) {
    if (spell.charges > 0) suffixes.push(`（${spell.charges} 充能）`);
    // 分类冷却优先于法术自身冷却（游戏内按分类冷却显示）
    const cooldownMs = spell.categoryCooldown > 0 ? spell.categoryCooldown : spell.cooldown;
    if (cooldownMs > 0) suffixes.push(`（${formatSpellTime(cooldownMs, 'cooldown', LOCALE)}）`);
  }
  if (spell.ppmRate > 0) suffixes.push(`（每分钟约触发 ${spell.ppmRate} 次）`);
  return `${prefix}：${body}${suffixes.join('')}`;
}

/** 宝石引用缺失（库里查不到该物品）时退回「宝石 #id」占位，与法术 / 附魔 / 套装口径一致 */
function buildSocketLine(
  socketColor: number,
  gemId: number,
  gem: TooltipGemRef | undefined,
): TooltipLine {
  const slotName = SOCKET_COLOR_NAMES_ZH[socketColor] ?? '插槽';
  const line: TooltipLine = { text: slotName, color: COLOR_GRAY };
  const socketKey = SOCKET_COLOR_KEYS[socketColor];
  if (socketKey) line.socket = socketKey;
  if (gemId > 0) {
    const gemName = gem?.nameZh ?? `宝石 #${gemId}`;
    line.text = `${slotName}：${gemName}`;
    if (gem) {
      line.parts = [
        { text: `${slotName}：` },
        { text: gemName, color: qualityColorOf(gem.quality) },
      ];
    }
  }
  return line;
}

/** 套装块：空行 → 黄字「套装名（已装备 N/M）」→ 品质色部件 → 已达件数绿字 / 未达灰字的加成；套装行缺失时退回「套装 #id」占位 */
function pushItemSetLines(
  lines: TooltipLine[],
  item: ItemDetail,
  ctx: ItemTooltipContext,
  params?: TooltipDynamicParams,
): void {
  const equippedIds = new Set((params?.pcs ?? []).filter((id) => id > 0));
  const set = ctx.itemSet;
  if (!set) {
    if (item.itemSetId === null) return;
    const suffix = equippedIds.size > 0 ? `（已装备 ${equippedIds.size} 件）` : '';
    lines.push({ text: `套装 #${item.itemSetId}${suffix}`, color: COLOR_GOLD });
    for (const pieceId of equippedIds) {
      lines.push({ text: `套装部件 #${pieceId}`, color: COLOR_SET_PIECE, indent: 1 });
    }
    return;
  }

  const equippedCount = set.pieces.filter((piece) => equippedIds.has(piece.itemId)).length;
  lines.push({ text: '' });
  lines.push({
    text: `${set.nameZh}（${equippedCount}/${set.pieces.length}）`,
    color: COLOR_GOLD,
  });
  for (const piece of set.pieces) {
    lines.push({ text: piece.nameZh, color: qualityColorOf(piece.quality), indent: 1 });
  }
  // 同步器按 ItemSet.dbc 槽位顺序写入，(4) 套装可能排在 (2) 前；展示按件数升序对齐 Wowhead
  for (const bonus of [...set.bonuses].sort((a, b) => a.threshold - b.threshold)) {
    const description = bonus.spellDescriptionZh || bonus.spellNameZh || `法术 #${bonus.spellId}`;
    lines.push({
      text: `(${bonus.threshold}) 套装：${description}`,
      color: equippedCount >= bonus.threshold ? COLOR_GREEN : COLOR_GRAY,
      indent: 1,
    });
  }
}

/**
 * 纯函数：从物品详情、外部引用上下文与可选动态参数拼装游戏原版黑框 Tooltip 载荷（不含标题重复行）。
 * 行序对齐 Wowhead / AoWoW：绑定 → 唯一 → 槽位｜类型 → 伤害｜速度 → 护甲 → 白字属性 / 抗性 → 插槽 →
 * 镶孔奖励 → 附魔 → 耐久 → 职业 / 种族 → 需求 → 物品等级（置底）→ 绿字效果 → 套装块 → 风味 → 卖价。
 */
export function buildItemTooltipPayload(
  item: ItemDetail,
  ctx: ItemTooltipContext,
  publicBaseUrl: string,
  params?: TooltipDynamicParams,
): TooltipPayload {
  const lines: TooltipLine[] = [];
  const { detail } = item;

  const bondingName = getBondingName(item.bonding, LOCALE);
  if (bondingName) {
    lines.push({ text: bondingName, color: COLOR_WHITE });
  }

  if ((detail.flags & ITEM_FLAG_UNIQUE_EQUIPPED) !== 0) {
    lines.push({ text: '唯一装备', color: COLOR_WHITE });
  } else if (detail.maxCount === 1) {
    lines.push({ text: '唯一', color: COLOR_WHITE });
  } else if (detail.maxCount > 1) {
    lines.push({ text: `唯一（${detail.maxCount}）`, color: COLOR_WHITE });
  }

  const subText = getItemSubText(item.itemClass, item.itemSubclass, item.inventoryType, LOCALE);
  const slotType = getItemSlotAndType(
    item.itemClass,
    item.itemSubclass,
    item.inventoryType,
    LOCALE,
  );
  if (item.itemClass === 1 && detail.containerSlots > 0) {
    lines.push({ text: `${detail.containerSlots}格${subText || '容器'}`, color: COLOR_WHITE });
  } else if (slotType) {
    lines.push(
      slotType.type
        ? { text: `${slotType.slot}  ${slotType.type}`, color: COLOR_WHITE, right: slotType.type }
        : { text: slotType.slot, color: COLOR_WHITE },
    );
  } else if (subText) {
    lines.push({ text: subText, color: COLOR_WHITE });
  }

  if (detail.weapon && detail.weapon.damages.length > 0) {
    const [first, ...rest] = detail.weapon.damages;
    if (first) {
      const schoolPrefix = first.type === 0 ? '' : (DAMAGE_TYPE_NAMES_ZH[first.type] ?? '');
      const damageText = `${Math.round(first.min)} - ${Math.round(first.max)} ${schoolPrefix}伤害`;
      if (detail.weapon.delay > 0) {
        const speedText = `速度 ${(detail.weapon.delay / 1000).toFixed(2)}`;
        lines.push({ text: `${damageText}  ${speedText}`, color: COLOR_WHITE, right: speedText });
      } else {
        lines.push({ text: damageText, color: COLOR_WHITE });
      }
    }
    for (const extraDmg of rest) {
      const school = DAMAGE_TYPE_NAMES_ZH[extraDmg.type] ?? '';
      lines.push({
        text: `+${Math.round(extraDmg.min)} - ${Math.round(extraDmg.max)} ${school}伤害`,
        color: COLOR_GREEN,
      });
    }
    // 列表字段 item.dps 在同步时已四舍五入到 2 位（53.95 → 显示 54.0），这里按原始伤害重算对齐 Wowhead 的 53.9
    const dps =
      detail.weapon.delay > 0
        ? detail.weapon.damages.reduce((sum, dmg) => sum + (dmg.min + dmg.max) / 2, 0) /
          (detail.weapon.delay / 1000)
        : item.dps;
    if (dps !== null) {
      lines.push({ text: `（每秒伤害 ${dps.toFixed(1)}）`, color: COLOR_WHITE });
    }
  }

  if (item.armor > 0) {
    lines.push({ text: `${item.armor} 点护甲`, color: COLOR_WHITE });
  }

  const secondaryStats: { type: number; value: number; name: string }[] = [];
  for (const stat of detail.statList) {
    const name = getStatTypeName(stat.type, LOCALE);
    if (!name) continue;
    if (PRIMARY_STAT_TYPES.has(stat.type)) {
      lines.push({ text: formatSignedStat(stat.value, name), color: COLOR_WHITE });
    } else {
      secondaryStats.push({ type: stat.type, value: stat.value, name });
    }
  }

  if (detail.resistances) {
    const resistEntries: readonly [string, number][] = [
      ['神圣', detail.resistances.holy],
      ['火焰', detail.resistances.fire],
      ['自然', detail.resistances.nature],
      ['冰霜', detail.resistances.frost],
      ['暗影', detail.resistances.shadow],
      ['奥术', detail.resistances.arcane],
    ];
    for (const [label, value] of resistEntries) {
      if (value > 0) {
        lines.push({ text: `+${value} ${label}抗性`, color: COLOR_WHITE });
      }
    }
  }

  if (detail.sockets.length > 0) {
    detail.sockets.forEach((socket, index) => {
      const gemId = params?.gems?.[index] ?? 0;
      lines.push(buildSocketLine(socket.color, gemId, gemId > 0 ? ctx.gems.get(gemId) : undefined));
    });
    if (detail.socketBonusSpellId > 0) {
      const enchant = ctx.enchants.get(detail.socketBonusSpellId);
      lines.push({
        text: `镶孔奖励：${enchant?.nameZh ?? `附魔 #${detail.socketBonusSpellId}`}`,
        color: COLOR_GRAY,
      });
    }
  }

  if (params?.ench !== undefined && params.ench > 0) {
    const enchant = ctx.enchants.get(params.ench);
    lines.push({ text: `附魔：${enchant?.nameZh ?? `#${params.ench}`}`, color: COLOR_GREEN });
  }

  if (detail.maxDurability > 0) {
    lines.push({
      text: `耐久度 ${detail.maxDurability} / ${detail.maxDurability}`,
      color: COLOR_WHITE,
    });
  }

  const classLine = buildClassLine(item.allowableClassMask);
  if (classLine) lines.push(classLine);
  const raceLabels = getAllowableRaceLabels(item.allowableRaceMask, LOCALE);
  if (raceLabels.length > 0) {
    lines.push({ text: `种族：${raceLabels.join('、')}`, color: COLOR_WHITE });
  }

  if (item.requiredLevel > 0) {
    lines.push({ text: `需要等级 ${item.requiredLevel}`, color: COLOR_WHITE });
  }
  if (ctx.skillNameZh) {
    const rankSuffix = detail.requiredSkillRank > 0 ? `（${detail.requiredSkillRank}）` : '';
    lines.push({ text: `需要 ${ctx.skillNameZh}${rankSuffix}`, color: COLOR_WHITE });
  }
  if (ctx.factionNameZh && detail.requiredReputationRank > 0) {
    const rankName = getReputationRankName(detail.requiredReputationRank, LOCALE);
    lines.push({ text: `需要 ${ctx.factionNameZh} - ${rankName}`, color: COLOR_WHITE });
  }
  if (detail.requiredSpellId > 0) {
    const spell = ctx.spells.get(detail.requiredSpellId);
    lines.push({
      text: `需要 ${spell?.nameZh ?? `法术 #${detail.requiredSpellId}`}`,
      color: COLOR_WHITE,
    });
  }

  if (item.itemLevel > 0) {
    lines.push({ text: `物品等级 ${item.itemLevel}`, color: COLOR_WHITE });
  }

  for (const stat of secondaryStats) {
    const text = formatEquipStatLine(stat.type, stat.value, stat.name);
    const rating = formatRatingPercent(stat.type, stat.value);
    const small = rating ? `（${rating} @ 等级 80）` : undefined;
    lines.push(
      small ? { text: `${text}${small}`, color: COLOR_GREEN, small } : { text, color: COLOR_GREEN },
    );
  }

  for (const spell of detail.spells) {
    if (spell.id <= 0) continue;
    lines.push({ text: buildItemSpellLineText(spell, ctx), color: COLOR_GREEN });
  }

  pushItemSetLines(lines, item, ctx, params);

  if (item.descriptionZh) {
    lines.push({ text: `“${item.descriptionZh}”`, color: COLOR_GOLD });
  }

  if (detail.sellPrice > 0) {
    lines.push({
      text: `卖价：${formatMoney(detail.sellPrice, LOCALE)}`,
      color: COLOR_WHITE,
      copper: detail.sellPrice,
    });
  }

  return {
    key: `item:${item.id}`,
    entityType: 'item',
    id: item.id,
    nameZh: item.nameZh,
    nameEn: item.nameEn,
    quality: item.quality,
    icon: item.icon,
    lines,
    url: buildEntityUrl(publicBaseUrl, 'item', item.id),
  };
}

/** 纯函数：从 NPC 详情拼装 Tooltip 载荷；NPC 无品质概念，quality 恒为 -1 由渲染端按精英色自行着色 */
export function buildNpcTooltipPayload(npc: NpcDetail, publicBaseUrl: string): TooltipPayload {
  const lines: TooltipLine[] = [];

  if (npc.subNameZh) {
    lines.push({ text: npc.subNameZh, color: COLOR_GOLD });
  }

  lines.push({
    text:
      npc.minLevel === npc.maxLevel
        ? `等级 ${npc.maxLevel}`
        : `等级 ${npc.minLevel} - ${npc.maxLevel}`,
    color: COLOR_WHITE,
  });

  // 普通（rank 0）不占行，避免每个 NPC 的 Tooltip 都挂着「普通」
  if (npc.rankType > 0) {
    lines.push({
      text: getCreatureRankName(npc.rankType, LOCALE),
      color: CREATURE_RANK_COLORS[npc.rankType] ?? COLOR_WHITE,
    });
  }

  if (npc.isBoss) {
    lines.push({ text: '首领', color: COLOR_GOLD });
  }

  if (npc.typeNameZh) {
    lines.push({ text: `类型：${npc.typeNameZh}`, color: COLOR_WHITE });
  }
  if (npc.familyNameZh) {
    lines.push({ text: `家族：${npc.familyNameZh}`, color: COLOR_WHITE });
  }

  if (npc.detail.factionNameZh) {
    lines.push({ text: `阵营：${npc.detail.factionNameZh}`, color: COLOR_WHITE });
  }
  const reaction = npc.detail.reaction;
  if (reaction.alliance !== 'neutral' || reaction.horde !== 'neutral') {
    lines.push({
      text: `对联盟 ${REACTION_NAMES_ZH[reaction.alliance]} / 对部落 ${REACTION_NAMES_ZH[reaction.horde]}`,
      color: reactionLineColor(reaction.alliance, reaction.horde),
    });
  }

  const flagLabels = getNpcFlagLabels(npc.npcFlags, LOCALE);
  if (flagLabels.length > 0) {
    lines.push({ text: flagLabels.join('、'), color: COLOR_GREEN });
  }

  return {
    key: `npc:${npc.id}`,
    entityType: 'npc',
    id: npc.id,
    nameZh: npc.nameZh,
    nameEn: npc.nameEn,
    quality: -1,
    icon: npc.icon,
    lines,
    url: buildEntityUrl(publicBaseUrl, 'npc', npc.id),
  };
}

/** 纯函数：从物体详情拼装 Tooltip 载荷（类型 / 交互标题 / 开启需求）；quality 恒为 -1 */
export function buildObjectTooltipPayload(
  object: ObjectDetail,
  publicBaseUrl: string,
): TooltipPayload {
  const lines: TooltipLine[] = [];

  if (object.detail.castBarCaptionZh) {
    lines.push({ text: object.detail.castBarCaptionZh, color: COLOR_GOLD });
  }

  const typeName = getGameObjectTypeName(object.objectType, LOCALE);
  if (typeName) {
    lines.push({ text: typeName, color: COLOR_WHITE });
  }

  if (object.detail.reqSkillNameZh) {
    const levelSuffix = object.reqSkillValue > 0 ? `（${object.reqSkillValue}）` : '';
    lines.push({ text: `需要${object.detail.reqSkillNameZh}${levelSuffix}`, color: COLOR_GRAY });
  }

  return {
    key: `object:${object.id}`,
    entityType: 'object',
    id: object.id,
    nameZh: object.nameZh,
    nameEn: object.nameEn,
    quality: -1,
    icon: '',
    lines,
    url: buildEntityUrl(publicBaseUrl, 'object', object.id),
  };
}

/** 任务目标文本中的客户端变量（$B 换行 / $N 玩家名 / $C 职业 …）在 Tooltip 里无上下文，折叠为空格 */
function stripQuestTextVariables(text: string): string {
  return text
    .replace(/\$[A-Za-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const QUEST_OBJECTIVES_TOOLTIP_MAX = 160;

/** 纯函数：从任务详情拼装 Tooltip 载荷（等级 / 需求 / 阵营 / 类型 / 日常 / 目标文本）；quality 恒为 -1 */
export function buildQuestTooltipPayload(
  quest: QuestDetail,
  publicBaseUrl: string,
): TooltipPayload {
  const lines: TooltipLine[] = [];
  const { detail } = quest;

  lines.push({
    text: detail.levelDynamic ? '等级 随玩家等级' : `等级 ${quest.questLevel}`,
    color: COLOR_WHITE,
  });

  if (quest.minLevel > 1) {
    lines.push({ text: `需要等级 ${quest.minLevel}`, color: COLOR_GRAY });
  }

  if (quest.side !== 3) {
    lines.push({ text: `仅限${QUEST_SIDE_NAMES_ZH[quest.side]}`, color: COLOR_WHITE });
  }

  if (detail.typeNameZh) {
    lines.push({ text: `类型：${detail.typeNameZh}`, color: COLOR_WHITE });
  }

  const cycleLabels: string[] = [];
  if (quest.isDaily) cycleLabels.push('日常任务');
  if (quest.isWeekly) cycleLabels.push('每周任务');
  if ((detail.specialFlags & QUEST_SPECIAL_FLAGS.MONTHLY) !== 0) cycleLabels.push('每月任务');
  if (quest.isRepeatable) cycleLabels.push('可重复');
  if (cycleLabels.length > 0) {
    lines.push({ text: cycleLabels.join('、'), color: COLOR_WHITE });
  }

  const objectivesText = stripQuestTextVariables(detail.text.zh.objectives);
  if (objectivesText) {
    lines.push({
      text:
        objectivesText.length > QUEST_OBJECTIVES_TOOLTIP_MAX
          ? `${objectivesText.slice(0, QUEST_OBJECTIVES_TOOLTIP_MAX)}…`
          : objectivesText,
      color: COLOR_WHITE,
    });
  }

  return {
    key: `quest:${quest.id}`,
    entityType: 'quest',
    id: quest.id,
    nameZh: quest.titleZh,
    nameEn: quest.titleEn,
    quality: -1,
    icon: '',
    lines,
    url: buildEntityUrl(publicBaseUrl, 'quest', quest.id),
  };
}

/** 纯函数：从法术详情拼装 Tooltip 载荷（施法 / 消耗 / 距离 / 冷却 / 描述 / 光环）；quality 恒为 -1 */
export function buildSpellTooltipPayload(
  spell: SpellDetail,
  publicBaseUrl: string,
): TooltipPayload {
  const lines: TooltipLine[] = [];
  const { detail } = spell;

  if (spell.rankZh) {
    lines.push({ text: spell.rankZh, color: COLOR_GOLD });
  }

  const castTime = formatSpellCastTime(
    {
      castTimeMs: spell.castTimeMs,
      channeled: detail.channeled,
      replacesAutoHit: detail.replacesAutoHit,
      requiresAmmo: detail.requiresAmmo,
      powerType: detail.powerType,
      powerCost: detail.powerCost,
    },
    LOCALE,
  );
  if (castTime) {
    lines.push({ text: castTime, color: COLOR_WHITE });
  }

  const powerCost = formatSpellPowerCost(
    {
      powerType: detail.powerType,
      powerCost: detail.powerCost,
      powerCostPct: detail.powerCostPct,
      powerPerSecond: detail.powerPerSecond,
      powerCostPerLevel: detail.powerCostPerLevel,
    },
    LOCALE,
  );
  if (powerCost) {
    lines.push({ text: powerCost, color: COLOR_WHITE });
  }

  if (detail.range) {
    const rangeText = formatSpellRange(
      {
        minHostile: detail.range.minHostile,
        maxHostile: detail.range.maxHostile,
        maxFriend: detail.range.maxFriend,
        flags: detail.range.flags,
        name: detail.range.nameZh,
        hidden: detail.hidesRange,
        replacesAutoHit: detail.replacesAutoHit,
      },
      LOCALE,
    );
    if (rangeText) {
      lines.push({ text: rangeText, color: COLOR_WHITE });
    }
  }

  if (!detail.hidesCooldown && spell.cooldownMs > 0) {
    lines.push({
      text: formatSpellTime(spell.cooldownMs, 'cooldown', LOCALE),
      color: COLOR_WHITE,
    });
  }

  if (spell.descriptionParsedZh) {
    lines.push({ text: spell.descriptionParsedZh, color: COLOR_WHITE });
  }
  if (spell.auraParsedZh) {
    lines.push({ text: spell.auraParsedZh, color: COLOR_GOLD });
  }

  return {
    key: `spell:${spell.id}`,
    entityType: 'spell',
    id: spell.id,
    nameZh: spell.nameZh,
    nameEn: spell.nameEn,
    quality: -1,
    icon: spell.icon,
    lines,
    url: buildEntityUrl(publicBaseUrl, 'spell', spell.id),
  };
}

/** 绝对图标地址只在出口统一拼装（随 Redis 版本缓存；换资产域需版本升级，sync 切表已带），builder 保持纯函数 */
function withIconUrl(payload: TooltipPayload): TooltipPayload {
  if (!assetBaseUrl || !payload.icon) return payload;
  return { ...payload, iconUrl: `${assetBaseUrl}/icons/${payload.icon}.webp` };
}

export async function getTooltip(
  entityType: TooltipEntityType,
  id: number,
  params?: TooltipDynamicParams,
): Promise<TooltipPayload> {
  const { publicBaseUrl } = await getSystemConfig();
  // NPC / 物体 / 任务 / 法术没有附魔 / 宝石 / 套装概念，动态参数无意义，恒走版本化 Redis 缓存
  if (
    entityType === 'npc' ||
    entityType === 'object' ||
    entityType === 'quest' ||
    entityType === 'spell'
  ) {
    const label =
      entityType === 'npc'
        ? 'NPC'
        : entityType === 'object'
          ? '物体'
          : entityType === 'quest'
            ? '任务'
            : '法术';
    const cached = await getOrSetCached(`tooltip:${entityType}:${id}`, async () => {
      if (entityType === 'npc') {
        const npc = await getNpcDetail(id);
        return withIconUrl(buildNpcTooltipPayload(npc, publicBaseUrl));
      }
      if (entityType === 'object') {
        const object = await getObjectDetail(id);
        return withIconUrl(buildObjectTooltipPayload(object, publicBaseUrl));
      }
      if (entityType === 'quest') {
        const quest = await getQuestDetail(id);
        return withIconUrl(buildQuestTooltipPayload(quest, publicBaseUrl));
      }
      const spell = await getSpellDetail(id);
      return withIconUrl(buildSpellTooltipPayload(spell, publicBaseUrl));
    });
    if (!cached) {
      throw AppError.notFound(`${label} ${id} 不存在`);
    }
    return cached;
  }

  if (entityType !== 'item') {
    throw AppError.notFound(`实体类型 ${entityType} 暂未同步`);
  }

  if (!hasDynamicParams(params)) {
    const cached = await getOrSetCached(`tooltip:item:${id}`, async () => {
      const item = await getItemDetail(id);
      const ctx = await loadItemTooltipContext(item);
      return withIconUrl(buildItemTooltipPayload(item, ctx, publicBaseUrl));
    });
    if (!cached) {
      throw AppError.notFound(`物品 ${id} 不存在`);
    }
    return cached;
  }

  // 带 ench/gems/pcs 的动态 Tooltip 绝不落 Redis（防键爆炸），仅走进程内定容 LRU
  const version = await getDataVersion();
  const lruKey = normalizeDynamicKey(version, entityType, id, params ?? {});
  const hit = dynamicTooltipLru.get(lruKey);
  if (hit) return hit;

  const item = await getItemDetail(id);
  const ctx = await loadItemTooltipContext(item, params);
  const payload = withIconUrl(buildItemTooltipPayload(item, ctx, publicBaseUrl, params));
  dynamicTooltipLru.set(lruKey, payload);
  return payload;
}

const KEY_PATTERN = /^([a-z]+):(.+)$/;

export function parseTooltipBatchKeys(rawKeys: string): ParsedTooltipKey[] {
  const parts = rawKeys
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    throw AppError.badRequest('keys 不能为空');
  }
  if (parts.length > TOOLTIP_BATCH_MAX_KEYS) {
    throw AppError.badRequest(`单次最多查询 ${TOOLTIP_BATCH_MAX_KEYS} 个 key`);
  }

  const seen = new Set<string>();
  const parsed: ParsedTooltipKey[] = [];
  for (const part of parts) {
    const match = KEY_PATTERN.exec(part);
    if (!match || !POSITIVE_ID_PATTERN.test(match[2] ?? '')) {
      throw AppError.badRequest(`非法 Tooltip key：${part}`);
    }
    const entityTypeResult = tooltipEntityTypeSchema.safeParse(match[1]);
    if (!entityTypeResult.success) {
      throw AppError.badRequest(`不支持的 Tooltip 实体类型：${match[1]}`);
    }
    const id = Number(match[2]);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw AppError.badRequest(`非法实体 ID：${part}`);
    }
    const canonical = `${entityTypeResult.data}:${id}`;
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    parsed.push({ entityType: entityTypeResult.data, id });
  }
  return parsed;
}

export async function getTooltipBatch(rawKeys: string): Promise<TooltipBatchSummary[]> {
  const parsed = parseTooltipBatchKeys(rawKeys);
  return findTooltipBatchSummaries(parsed);
}

export function clearDynamicTooltipCacheForTest(): void {
  dynamicTooltipLru.clear();
}
