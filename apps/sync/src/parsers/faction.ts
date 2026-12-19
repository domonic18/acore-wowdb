import type { Reaction } from '@acore-wowdb/shared';

/**
 * FactionTemplate.dbc 的 OurMask / FriendlyMask / HostileMask 共用的阵营组位
 * （SharedDefines.h FactionMask）：玩家模板 OurMask = PLAYER|ALLIANCE = 3、PLAYER|HORDE = 5。
 */
export const FACTION_MASK = {
  PLAYER: 1,
  ALLIANCE: 2,
  HORDE: 4,
  MONSTER: 8,
} as const;

export interface FactionTemplateEntry {
  readonly id: number;
  /** Faction.dbc ID */
  readonly factionId: number;
  readonly ourMask: number;
  readonly friendlyMask: number;
  readonly hostileMask: number;
  readonly enemyFactions: readonly number[];
  readonly friendFactions: readonly number[];
}

/** 阵营归属：0 中立 / 1 联盟 / 2 部落 / 3 双方，与 SIDE_NAMES_ZH 键一致 */
export type CreatureSide = 0 | 1 | 2 | 3;

export interface CreatureReaction {
  readonly alliance: Reaction;
  readonly horde: Reaction;
}

export interface CreatureFactionInfo extends CreatureReaction {
  readonly side: CreatureSide;
}

/** FactionTemplate 1 = 联盟玩家、2 = 部落玩家 */
const PLAYER_TEMPLATE_IDS = { alliance: 1, horde: 2 } as const;

const NEUTRAL: CreatureFactionInfo = { side: 0, alliance: 'neutral', horde: 'neutral' };

/**
 * 玩家对生物的反应（Unit::GetFactionReactionTo 的掩码部分）：
 * 任一方敌对掩码命中对方所属组 → 敌对；同阵营 / 友好掩码 / 友好列表 → 友善；其余中立。
 * 声望阵营（如塞纳里奥议会）按玩家默认中立声望处理，不追踪个人声望。
 */
function reactionBetween(
  self: FactionTemplateEntry | undefined,
  player: FactionTemplateEntry | undefined,
): Reaction {
  if (!self || !player) return 'neutral';
  if (self.hostileMask & player.ourMask || player.hostileMask & self.ourMask) return 'hostile';
  if (self.factionId !== 0 && self.factionId === player.factionId) return 'friendly';
  if (self.friendlyMask & player.ourMask || player.friendlyMask & self.ourMask) return 'friendly';
  if (self.friendFactions.includes(player.factionId)) return 'friendly';
  if (self.enemyFactions.includes(player.factionId)) return 'hostile';
  return 'neutral';
}

/**
 * creature_template.faction（FactionTemplate ID）→ 阵营归属与对联盟 / 部落玩家的反应。
 * 只敌对一方归入另一方；双方友善归「双方」；双方敌对或中立均为 0。
 * 任一玩家模板缺失时无法得知该侧真实反应，不判定 side（避免把单侧敌对误归阵营）。
 */
export function resolveCreatureFaction(
  factionTemplateId: number,
  templates: ReadonlyMap<number, FactionTemplateEntry>,
): CreatureFactionInfo {
  if (factionTemplateId === 0) return NEUTRAL;
  const self = templates.get(factionTemplateId);
  if (!self) return NEUTRAL;
  const alliancePlayer = templates.get(PLAYER_TEMPLATE_IDS.alliance);
  const hordePlayer = templates.get(PLAYER_TEMPLATE_IDS.horde);
  const alliance = reactionBetween(self, alliancePlayer);
  const horde = reactionBetween(self, hordePlayer);
  let side: CreatureSide = 0;
  if (alliancePlayer && hordePlayer) {
    if (alliance === 'hostile' && horde !== 'hostile') side = 2;
    else if (horde === 'hostile' && alliance !== 'hostile') side = 1;
    else if (alliance === 'friendly' && horde === 'friendly') side = 3;
  }
  return { side, alliance, horde };
}

// ============================================================
// Faction.dbc（声望阵营）归属推导
// ============================================================

/** 共享阵营位：1 人类 / 2 兽人 / 4 矮人 / 8 暗夜精灵 / 16 亡灵 / 32 牛头人 / 64 侏儒 / 128 巨魔 / 512 血精灵 / 1024 德莱尼 */
const FACTION_RACE_ALLIANCE = ((1 << 0) | (1 << 2) | (1 << 3) | (1 << 6) | (1 << 10)) >>> 0;
const FACTION_RACE_HORDE = ((1 << 1) | (1 << 4) | (1 << 5) | (1 << 7) | (1 << 9)) >>> 0;
/** 3.3.5 声望门槛：敌对 = -6000..-3001，冷淡 = -3000..-1（仍可修声望） */
const REP_HOSTILE_MIN = -3000;

/**
 * Faction.dbc 的 BaseRepRaceMask_1..4 / BaseRepValue_1..4 → 阵营归属（1 联盟 / 2 部落 / 3 双方）。
 * 每个种族取最后一个命中槽位的基础声望（特化槽位覆盖通用槽位，与客户端一致）；
 * 一方全部非敌对且另一方存在敌对种族归该方，双侧均可修 / 均敌对 / 无种族槽位均为双方
 * （黑锋骑士团、藏宝海湾、血帆海盗等无归属或全员敌对的阵营不在列表上做阵营筛选）。
 */
export function resolveFactionSide(
  raceMasks: readonly number[],
  baseRepValues: readonly number[],
): 1 | 2 | 3 {
  let allyOk = false;
  let allyHostile = false;
  let hordeOk = false;
  let hordeHostile = false;
  let anyMask = false;
  for (let bit = 0; bit < 32; bit++) {
    const race = (1 << bit) >>> 0;
    let value: number | null = null;
    for (let slot = 0; slot < raceMasks.length; slot++) {
      const mask = raceMasks[slot];
      if (mask !== undefined && (mask >>> 0) & race) value = baseRepValues[slot] ?? 0;
    }
    if (value === null) continue;
    anyMask = true;
    const ok = value >= REP_HOSTILE_MIN;
    if (FACTION_RACE_ALLIANCE & race) {
      if (ok) allyOk = true;
      else allyHostile = true;
    } else if (FACTION_RACE_HORDE & race) {
      if (ok) hordeOk = true;
      else hordeHostile = true;
    }
  }
  if (!anyMask) return 3;
  if (allyOk && !allyHostile && hordeHostile) return 1;
  if (hordeOk && !hordeHostile && allyHostile) return 2;
  return 3;
}
