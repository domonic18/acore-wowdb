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
