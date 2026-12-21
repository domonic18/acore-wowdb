import { type Locale } from '../constants/locale.js';
import {
  EXPANSION_NAMES_EN,
  EXPANSION_NAMES_ZH,
  GAMEOBJECT_TYPE_NAMES_EN,
  GAMEOBJECT_TYPE_NAMES_ZH,
  REACTION_NAMES_EN,
  REACTION_NAMES_ZH,
  REPUTATION_RANK_NAMES_EN,
  REPUTATION_RANK_NAMES_ZH,
  SIDE_NAMES_EN,
  SIDE_NAMES_ZH,
  ZONE_TYPE_NAMES_EN,
  ZONE_TYPE_NAMES_ZH,
  type Reaction,
  type ZoneType,
} from '../constants/game.js';

export function getZoneTypeName(zoneType: ZoneType, locale: Locale): string {
  return locale === 'en-US' ? ZONE_TYPE_NAMES_EN[zoneType] : ZONE_TYPE_NAMES_ZH[zoneType];
}

export function getExpansionName(expansion: number, locale: Locale): string {
  return (locale === 'en-US' ? EXPANSION_NAMES_EN : EXPANSION_NAMES_ZH)[expansion] ?? '';
}

export function getGameObjectTypeName(objectType: number, locale: Locale): string {
  return (
    (locale === 'en-US' ? GAMEOBJECT_TYPE_NAMES_EN : GAMEOBJECT_TYPE_NAMES_ZH)[objectType] ?? ''
  );
}

export function getSideName(side: number, locale: Locale): string {
  return (locale === 'en-US' ? SIDE_NAMES_EN : SIDE_NAMES_ZH)[side] ?? '';
}

export function getReactionName(reaction: Reaction, locale: Locale): string {
  return locale === 'en-US' ? REACTION_NAMES_EN[reaction] : REACTION_NAMES_ZH[reaction];
}

/** 声望等级（ReputationRank 0 仇恨 … 7 崇拜）→ 名称，未知等级返回空串 */
export function getReputationRankName(rank: number, locale: Locale): string {
  return (locale === 'en-US' ? REPUTATION_RANK_NAMES_EN : REPUTATION_RANK_NAMES_ZH)[rank] ?? '';
}
