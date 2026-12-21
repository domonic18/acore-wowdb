import { describe, expect, it } from 'vitest';

import { PLAYER_CLASS_COLORS, PLAYER_CLASS_MASK_NAMES_ZH } from '../constants/game.js';
import {
  PLAYER_CLASS_IDS,
  classIdMask,
  classIdsOfMask,
  getAllowableClassLabels,
  getAllowableRaceLabels,
} from './player.js';

describe('classIdMask / classIdsOfMask', () => {
  it('当职业 ID 为 1 与 11 时应分别映射到首位与第 11 位', () => {
    expect(classIdMask(1)).toBe(1);
    expect(classIdMask(11)).toBe(1024);
  });

  it('当掩码含多个职业位时应按 ID 升序展开', () => {
    expect(classIdsOfMask(1024 | 1 | 32)).toEqual([1, 6, 11]);
  });

  it('当掩码为 0 / 负数 / 全位时应视为不限并返回空数组', () => {
    expect(classIdsOfMask(0)).toEqual([]);
    expect(classIdsOfMask(-1)).toEqual([]);
    expect(classIdsOfMask(0xffffffff)).toEqual([]);
  });

  it('当掩码低 15 位全 1（32767，ICC 武器写法）时应视为全职业不限并返回空数组', () => {
    expect(classIdsOfMask(32767)).toEqual([]);
    expect(getAllowableClassLabels(32767, 'zh-CN')).toEqual([]);
  });

  it('当掩码含未用位（10）时应只输出已知职业', () => {
    expect(classIdsOfMask(512 | 2)).toEqual([2]);
  });

  it('当遍历职业 ID 时每个都应有位掩码名与职业色', () => {
    for (const classId of PLAYER_CLASS_IDS) {
      expect(PLAYER_CLASS_MASK_NAMES_ZH[classIdMask(classId)]).toBeTruthy();
      expect(PLAYER_CLASS_COLORS[classId]).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('getAllowableClassLabels', () => {
  it('当掩码含多个职业位时应按位值升序展开', () => {
    expect(getAllowableClassLabels(1 | 32 | 1024, 'zh-CN')).toEqual(['战士', '死亡骑士', '德鲁伊']);
    expect(getAllowableClassLabels(1 | 32 | 1024, 'en-US')).toEqual([
      'Warrior',
      'Death Knight',
      'Druid',
    ]);
  });

  it('当掩码为 0 或无符号 -1 时应视为不限并返回空数组', () => {
    expect(getAllowableClassLabels(0, 'zh-CN')).toEqual([]);
    expect(getAllowableClassLabels(0xffffffff, 'zh-CN')).toEqual([]);
  });
});

describe('getAllowableRaceLabels', () => {
  it('当掩码含多个种族位时应按位值升序展开', () => {
    expect(getAllowableRaceLabels(1 | 8 | 1024, 'en-US')).toEqual([
      'Human',
      'Night Elf',
      'Draenei',
    ]);
  });

  it('当掩码含未知位时应只输出已知种族', () => {
    expect(getAllowableRaceLabels(2 | 256, 'zh-CN')).toEqual(['兽人']);
  });

  it('当掩码覆盖全部已知种族（32767）时应视为不限并返回空数组', () => {
    expect(getAllowableRaceLabels(32767, 'zh-CN')).toEqual([]);
  });
});
