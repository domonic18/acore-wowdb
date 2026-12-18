import {
  CREATURE_RANK_COLORS,
  DAMAGE_TYPE_NAMES_ZH,
  ENTITY_PATH_SEGMENTS,
  QUEST_SIDE_NAMES_ZH,
  QUEST_SPECIAL_FLAGS,
  REACTION_NAMES_ZH,
  buildEntityUrl,
  formatMoney,
  formatSpellCastTime,
  formatSpellPowerCost,
  formatSpellRange,
  formatSpellTime,
  getBondingName,
  getCreatureRankName,
  getGameObjectTypeName,
  getItemSubText,
  getNpcFlagLabels,
  getStatTypeName,
  tooltipEntityTypeSchema,
  type ItemDetail,
  type Locale,
  type NpcDetail,
  type ObjectDetail,
  type QuestDetail,
  type Reaction,
  type SpellDetail,
  type TooltipBatchSummary,
  type TooltipEntityType,
  type TooltipLine,
  type TooltipPayload,
} from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import { findTooltipBatchSummaries, type ParsedTooltipKey } from '../repositories/tooltip.repo.js';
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

/** 纯函数：从物品详情与可选动态参数拼装游戏原版黑框 Tooltip 载荷（不含标题重复行） */
export function buildItemTooltipPayload(
  item: ItemDetail,
  publicBaseUrl: string,
  params?: TooltipDynamicParams,
): TooltipPayload {
  const lines: TooltipLine[] = [];
  const { detail } = item;

  if (item.itemLevel > 0) {
    lines.push({ text: `物品等级 ${item.itemLevel}`, color: COLOR_GOLD });
  }

  const bondingName = getBondingName(item.bonding, LOCALE);
  if (bondingName) {
    lines.push({ text: bondingName, color: COLOR_WHITE });
  }

  if (detail.maxCount === 1) {
    lines.push({ text: '唯一', color: COLOR_WHITE });
  } else if (detail.maxCount > 1) {
    lines.push({ text: `唯一（${detail.maxCount}）`, color: COLOR_WHITE });
  }

  const subText = getItemSubText(item.itemClass, item.itemSubclass, item.inventoryType, LOCALE);
  if (item.itemClass === 1 && detail.containerSlots > 0) {
    lines.push({ text: `${detail.containerSlots}格${subText || '容器'}`, color: COLOR_WHITE });
  } else if (subText) {
    lines.push({ text: subText, color: COLOR_WHITE });
  }

  if (detail.weapon && detail.weapon.damages.length > 0) {
    const [first, ...rest] = detail.weapon.damages;
    if (first) {
      const schoolPrefix = first.type === 0 ? '' : (DAMAGE_TYPE_NAMES_ZH[first.type] ?? '');
      const damageText = `${Math.round(first.min)} - ${Math.round(first.max)} ${schoolPrefix}伤害`;
      const speedText =
        detail.weapon.delay > 0 ? `  速度 ${(detail.weapon.delay / 1000).toFixed(2)}` : '';
      lines.push({ text: `${damageText}${speedText}`, color: COLOR_WHITE });
    }
    for (const extraDmg of rest) {
      const school = DAMAGE_TYPE_NAMES_ZH[extraDmg.type] ?? '';
      lines.push({
        text: `+${Math.round(extraDmg.min)} - ${Math.round(extraDmg.max)} ${school}伤害`,
        color: COLOR_WHITE,
      });
    }
    if (item.dps !== null) {
      lines.push({ text: `（每秒伤害 ${item.dps.toFixed(2)}）`, color: COLOR_WHITE });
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
      const pluggedGem = params?.gems?.[index];
      const slotName = SOCKET_COLOR_NAMES_ZH[socket.color] ?? '插槽';
      if (pluggedGem && pluggedGem > 0) {
        lines.push({ text: `${slotName}：宝石 #${pluggedGem}`, color: COLOR_WHITE });
      } else {
        lines.push({ text: slotName, color: COLOR_GRAY });
      }
    });
    if (detail.socketBonusSpellId > 0) {
      lines.push({
        text: `插槽奖励：法术 #${detail.socketBonusSpellId}`,
        color: COLOR_GRAY,
      });
    }
  }

  if (params?.ench && params.ench > 0) {
    lines.push({ text: `附魔：#${params.ench}`, color: COLOR_GREEN });
  }

  if (detail.maxDurability > 0) {
    lines.push({
      text: `耐久度 ${detail.maxDurability} / ${detail.maxDurability}`,
      color: COLOR_WHITE,
    });
  }

  if (item.requiredLevel > 0) {
    lines.push({ text: `需要等级 ${item.requiredLevel}`, color: COLOR_WHITE });
  }

  for (const stat of secondaryStats) {
    lines.push({
      text: formatEquipStatLine(stat.type, stat.value, stat.name),
      color: COLOR_GREEN,
    });
  }

  for (const spell of detail.spells) {
    if (spell.id <= 0) continue;
    const prefix = SPELL_TRIGGER_PREFIX_ZH[spell.trigger] ?? '效果';
    lines.push({ text: `${prefix}：法术 #${spell.id}`, color: COLOR_GREEN });
  }

  if (item.itemSetId !== null) {
    const equippedPcs = params?.pcs ? [...new Set(params.pcs)].filter((id) => id > 0) : [];
    const suffix = equippedPcs.length > 0 ? `（已装备 ${equippedPcs.length} 件）` : '';
    lines.push({ text: `套装 #${item.itemSetId}${suffix}`, color: COLOR_GOLD });
    for (const pieceId of equippedPcs) {
      lines.push({
        text: `套装部件 #${pieceId}`,
        color: COLOR_SET_PIECE,
        indent: 1,
      });
    }
  }

  if (item.descriptionZh) {
    lines.push({ text: `“${item.descriptionZh}”`, color: COLOR_GOLD });
  }

  if (detail.sellPrice > 0) {
    lines.push({ text: `售价：${formatMoney(detail.sellPrice, LOCALE)}`, color: COLOR_WHITE });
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
    url: buildEntityUrl(publicBaseUrl, ENTITY_PATH_SEGMENTS.item, item.id),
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
    url: buildEntityUrl(publicBaseUrl, ENTITY_PATH_SEGMENTS.npc, npc.id),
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
    url: buildEntityUrl(publicBaseUrl, ENTITY_PATH_SEGMENTS.object, object.id),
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
    url: buildEntityUrl(publicBaseUrl, ENTITY_PATH_SEGMENTS.quest, quest.id),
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
    url: buildEntityUrl(publicBaseUrl, ENTITY_PATH_SEGMENTS.spell, spell.id),
  };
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
        return buildNpcTooltipPayload(npc, publicBaseUrl);
      }
      if (entityType === 'object') {
        const object = await getObjectDetail(id);
        return buildObjectTooltipPayload(object, publicBaseUrl);
      }
      if (entityType === 'quest') {
        const quest = await getQuestDetail(id);
        return buildQuestTooltipPayload(quest, publicBaseUrl);
      }
      const spell = await getSpellDetail(id);
      return buildSpellTooltipPayload(spell, publicBaseUrl);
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
      return buildItemTooltipPayload(item, publicBaseUrl);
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
  const payload = buildItemTooltipPayload(item, publicBaseUrl, params);
  dynamicTooltipLru.set(lruKey, payload);
  return payload;
}

const KEY_PATTERN = /^([a-z]+):([1-9]\d*)$/;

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
    if (!match) {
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
