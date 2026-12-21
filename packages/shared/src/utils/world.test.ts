import { describe, expect, it } from 'vitest';

import {
  GAMEOBJECT_TYPE_NAMES_EN,
  GAMEOBJECT_TYPE_NAMES_ZH,
  REPUTATION_RANK_NAMES_EN,
  REPUTATION_RANK_NAMES_ZH,
  SIDE_NAMES_EN,
  SIDE_NAMES_ZH,
  ZONE_TYPE_NAMES_EN,
  ZONE_TYPE_NAMES_ZH,
  ZONE_TYPES,
} from '../constants/game.js';
import {
  getExpansionName,
  getGameObjectTypeName,
  getReactionName,
  getReputationRankName,
  getSideName,
  getZoneTypeName,
} from './world.js';

describe('世界静态名表', () => {
  it('当核对区域类型时中文 / 英文表应覆盖全部 ZONE_TYPES', () => {
    for (const type of ZONE_TYPES) {
      expect(ZONE_TYPE_NAMES_ZH[type]).not.toBe('');
      expect(ZONE_TYPE_NAMES_EN[type]).not.toBe('');
      expect(getZoneTypeName(type, 'zh-CN')).toBe(ZONE_TYPE_NAMES_ZH[type]);
      expect(getZoneTypeName(type, 'en-US')).toBe(ZONE_TYPE_NAMES_EN[type]);
    }
  });

  it('当查询物体类型名时应覆盖 0–35 且中英键集一致', () => {
    for (let type = 0; type <= 35; type++) {
      expect(GAMEOBJECT_TYPE_NAMES_ZH[type]).not.toBeUndefined();
      expect(GAMEOBJECT_TYPE_NAMES_EN[type]).not.toBeUndefined();
    }
    expect(Object.keys(GAMEOBJECT_TYPE_NAMES_ZH)).toEqual(Object.keys(GAMEOBJECT_TYPE_NAMES_EN));
    expect(getGameObjectTypeName(3, 'zh-CN')).toBe('箱子');
    expect(getGameObjectTypeName(3, 'en-US')).toBe('Chest');
    expect(getGameObjectTypeName(99, 'zh-CN')).toBe('');
  });

  it('当查询阵营名时应覆盖 0–3 且中英键集一致', () => {
    expect(Object.keys(SIDE_NAMES_ZH)).toEqual(Object.keys(SIDE_NAMES_EN));
    expect(getSideName(1, 'zh-CN')).toBe('联盟');
    expect(getSideName(2, 'en-US')).toBe('Horde');
    expect(getSideName(9, 'zh-CN')).toBe('');
  });

  it('当查询资料片名时应覆盖 0–2', () => {
    expect(getExpansionName(2, 'zh-CN')).toBe('巫妖王之怒');
    expect(getExpansionName(2, 'en-US')).toBe('Wrath of the Lich King');
    expect(getExpansionName(3, 'zh-CN')).toBe('');
  });

  it('当查询反应名时应区分中英', () => {
    expect(getReactionName('hostile', 'zh-CN')).toBe('敌对');
    expect(getReactionName('friendly', 'en-US')).toBe('Friendly');
  });

  it('当查询声望等级名时应覆盖 0–7 且中英键集一致', () => {
    for (let rank = 0; rank <= 7; rank++) {
      expect(REPUTATION_RANK_NAMES_ZH[rank]).toBeTruthy();
      expect(REPUTATION_RANK_NAMES_EN[rank]).toBeTruthy();
      expect(getReputationRankName(rank, 'zh-CN')).toBe(REPUTATION_RANK_NAMES_ZH[rank]);
      expect(getReputationRankName(rank, 'en-US')).toBe(REPUTATION_RANK_NAMES_EN[rank]);
    }
    expect(Object.keys(REPUTATION_RANK_NAMES_ZH)).toEqual(Object.keys(REPUTATION_RANK_NAMES_EN));
    expect(getReputationRankName(2, 'zh-CN')).toBe('冷淡');
    expect(getReputationRankName(7, 'en-US')).toBe('Exalted');
    expect(getReputationRankName(8, 'zh-CN')).toBe('');
  });
});
