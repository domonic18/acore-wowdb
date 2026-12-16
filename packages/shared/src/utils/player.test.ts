import { describe, expect, it } from 'vitest';

import { getAllowableClassLabels, getAllowableRaceLabels } from './player.js';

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
});
