import { describe, expect, it } from 'vitest';

import { computeZoneLevelRanges, type ZoneCreatureLevelRow } from './zone-levels.js';

function row(zoneId: number, minLevel: number, maxLevel: number, spawnCount: number) {
  return { zoneId, minLevel, maxLevel, spawnCount } satisfies ZoneCreatureLevelRow;
}

describe('computeZoneLevelRanges', () => {
  it('当区域只有一种生物时应直接取其等级', () => {
    expect(computeZoneLevelRanges([row(12, 5, 6, 10)]).get(12)).toEqual({
      minLevel: 5,
      maxLevel: 6,
    });
  });

  it('当少数高等级节日 NPC 混在低等级刷新点中时应抑制离群值', () => {
    const ranges = computeZoneLevelRanges([row(12, 1, 10, 90), row(12, 80, 80, 10)]);
    expect(ranges.get(12)).toEqual({ minLevel: 1, maxLevel: 10 });
  });

  it('当高等级样本权重达到两成时应抬高下界', () => {
    const ranges = computeZoneLevelRanges([row(495, 68, 70, 60), row(495, 80, 80, 40)]);
    expect(ranges.get(495)).toEqual({ minLevel: 68, maxLevel: 80 });
  });

  it('当最高等级样本不足两成时应由次高档抬升上界', () => {
    const ranges = computeZoneLevelRanges([
      row(495, 68, 70, 70),
      row(495, 71, 72, 25),
      row(495, 80, 80, 5),
    ]);
    expect(ranges.get(495)).toEqual({ minLevel: 68, maxLevel: 72 });
  });

  it('当累计权重恰等于分位数阈值时应取该样本', () => {
    const ranges = computeZoneLevelRanges([
      row(12, 1, 10, 3),
      row(12, 5, 20, 9),
      row(12, 80, 80, 3),
    ]);
    expect(ranges.get(12)).toEqual({ minLevel: 1, maxLevel: 20 });
  });

  it('当输入未按等级排序时应先排序再取分位数', () => {
    const ranges = computeZoneLevelRanges([row(1, 60, 60, 1), row(1, 1, 5, 99)]);
    expect(ranges.get(1)).toEqual({ minLevel: 1, maxLevel: 5 });
  });

  it('当多个区域混合输入时应分别统计', () => {
    const ranges = computeZoneLevelRanges([row(1, 1, 5, 10), row(2, 60, 65, 10)]);
    expect(ranges.get(1)).toEqual({ minLevel: 1, maxLevel: 5 });
    expect(ranges.get(2)).toEqual({ minLevel: 60, maxLevel: 65 });
  });

  it('当 zoneId / 等级 / 刷新数为非正数时应忽略该行', () => {
    const ranges = computeZoneLevelRanges([
      row(0, 1, 5, 10),
      row(3, 0, 5, 10),
      row(3, 1, 0, 10),
      row(3, 1, 5, 0),
    ]);
    expect(ranges.size).toBe(0);
  });

  it('当源数据 min_level 大于 max_level 时应钳制 max 不低于 min', () => {
    expect(computeZoneLevelRanges([row(7, 50, 10, 1)]).get(7)).toEqual({
      minLevel: 50,
      maxLevel: 50,
    });
  });
});
