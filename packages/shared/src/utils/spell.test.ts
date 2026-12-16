import { describe, expect, it } from 'vitest';

import {
  formatSpellCastTime,
  formatSpellPowerCost,
  formatSpellRange,
  formatSpellTime,
  getSpellCategoryName,
  getSpellSchoolName,
  getSpellSchoolNames,
  getItemSpellTriggerName,
  getRecipeDifficultyColor,
  resolveSpellPowerCost,
} from './spell.js';

describe('formatSpellTime', () => {
  it.each([
    [0, '直到主动取消'],
    [4000, '4 秒'],
    [1500, '1.5 秒'],
    [9000, '9 秒'],
    [90_000, '1.5 分钟'],
    [300_000, '5 分钟'],
    [10_800_000, '3 小时'],
    [86_400_000, '1 天'],
    [302_400_000, '3.5 天'],
  ])('当时长为 %i ms 时中文应显示「%s」', (ms, expected) => {
    expect(formatSpellTime(ms, 'duration', 'zh-CN')).toBe(expected);
  });

  it('当时长 / 施法 / 冷却同值时应各用自己的文案表与精度', () => {
    expect(formatSpellTime(1500, 'castTime', 'zh-CN')).toBe('1.5 秒施法时间');
    expect(formatSpellTime(1500, 'cooldown', 'zh-CN')).toBe('1.5 秒冷却时间');
    expect(formatSpellTime(0, 'castTime', 'zh-CN')).toBe('瞬发法术');
    expect(formatSpellTime(0, 'cooldown', 'zh-CN')).toBe('即时冷却');
  });

  it('当换算结果为无限小数时应按有效数字保留（时长 2 位、冷却 3 位）', () => {
    expect(formatSpellTime(100_000, 'duration', 'zh-CN')).toBe('1.7 分钟');
    expect(formatSpellTime(100_000, 'cooldown', 'zh-CN')).toBe('1.67 分钟冷却时间');
  });

  it('当语言为英文时应使用英文单位', () => {
    expect(formatSpellTime(0, 'duration', 'en-US')).toBe('Until cancelled');
    expect(formatSpellTime(4000, 'duration', 'en-US')).toBe('4 sec');
    expect(formatSpellTime(10_800_000, 'duration', 'en-US')).toBe('3 hour');
    expect(formatSpellTime(1500, 'castTime', 'en-US')).toBe('1.5 sec cast');
    expect(formatSpellTime(3600_000, 'cooldown', 'en-US')).toBe('1 hour cooldown');
  });

  it('当传入负数或非有限值时应按 0 处理', () => {
    expect(formatSpellTime(-5, 'duration', 'zh-CN')).toBe('直到主动取消');
    expect(formatSpellTime(Number.NaN, 'cooldown', 'zh-CN')).toBe('即时冷却');
  });
});

describe('formatSpellCastTime', () => {
  const base = {
    channeled: false,
    replacesAutoHit: false,
    requiresAmmo: false,
    powerType: 0,
    powerCost: 0,
  };

  it('当施法时间为正时应直接格式化', () => {
    expect(formatSpellCastTime({ ...base, castTimeMs: 1500 }, 'zh-CN')).toBe('1.5 秒施法时间');
    expect(formatSpellCastTime({ ...base, castTimeMs: 3000 }, 'en-US')).toBe('3 sec cast');
  });

  it('当施法时间为 0 时应按引导 / 法力消耗 / 顺劈斩 / 弹药 / 瞬发依次判断', () => {
    expect(formatSpellCastTime({ ...base, castTimeMs: 0, channeled: true }, 'zh-CN')).toBe(
      '需引导',
    );
    expect(formatSpellCastTime({ ...base, castTimeMs: 0, channeled: true }, 'en-US')).toBe(
      'Channeled',
    );
    expect(formatSpellCastTime({ ...base, castTimeMs: 0, powerCost: 20 }, 'zh-CN')).toBe(
      '瞬发法术',
    );
    expect(
      formatSpellCastTime(
        { ...base, castTimeMs: 0, replacesAutoHit: true, requiresAmmo: true },
        'zh-CN',
      ),
    ).toBe('下一次近战武器攻击');
    expect(formatSpellCastTime({ ...base, castTimeMs: 0, requiresAmmo: true }, 'zh-CN')).toBe(
      '攻击速度',
    );
    expect(formatSpellCastTime({ ...base, castTimeMs: 0 }, 'zh-CN')).toBe('瞬发');
    expect(formatSpellCastTime({ ...base, castTimeMs: 0 }, 'en-US')).toBe('Instant');
  });
});

describe('formatSpellRange', () => {
  const base = {
    minHostile: 0,
    maxFriend: 35,
    flags: 0,
    name: '',
    hidden: false,
    replacesAutoHit: false,
  };

  it('当无距离或隐藏距离 / 顺劈斩时应返回空串', () => {
    expect(formatSpellRange({ ...base, maxHostile: 0 }, 'zh-CN')).toBe('');
    expect(formatSpellRange({ ...base, maxHostile: 35, hidden: true }, 'zh-CN')).toBe('');
    expect(formatSpellRange({ ...base, maxHostile: 35, replacesAutoHit: true }, 'zh-CN')).toBe('');
  });

  it('当距离类型为近战或 ≥ 50000 码时应使用固定文案', () => {
    expect(formatSpellRange({ ...base, maxHostile: 5, flags: 1 }, 'zh-CN')).toBe('近战范围');
    expect(formatSpellRange({ ...base, maxHostile: 50_000 }, 'en-US')).toBe('Unlimited Range');
  });

  it('当距离有名称时应附在括号内（nfuwow 口径）', () => {
    expect(formatSpellRange({ ...base, maxHostile: 35, name: '中远程' }, 'zh-CN')).toBe(
      '35 码 (中远程)',
    );
    expect(formatSpellRange({ ...base, maxHostile: 35, name: '中远程' }, 'en-US')).toBe(
      '35 yd (中远程)',
    );
  });

  it('当存在最小距离时应显示区间且远程类型最小距离 +5', () => {
    expect(
      formatSpellRange({ ...base, minHostile: 10, maxHostile: 30, maxFriend: 30 }, 'zh-CN'),
    ).toBe('10-30 码');
    expect(formatSpellRange({ ...base, maxHostile: 30, maxFriend: 30, flags: 2 }, 'zh-CN')).toBe(
      '5-30 码',
    );
  });

  it('当敌方与友方距离不同时应分别标明', () => {
    expect(formatSpellRange({ ...base, maxHostile: 30, maxFriend: 40 }, 'zh-CN')).toBe(
      '敌方 30 码 / 友方 40 码',
    );
  });
});

describe('formatSpellPowerCost', () => {
  const base = { powerCost: 0, powerCostPct: 0, powerPerSecond: 0, powerCostPerLevel: 0 };

  it('当百分比为正时应优先显示基础资源百分比', () => {
    expect(
      formatSpellPowerCost({ ...base, powerType: 0, powerCost: 50, powerCostPct: 8 }, 'zh-CN'),
    ).toBe('8% 的基础法力值');
    expect(formatSpellPowerCost({ ...base, powerType: 0, powerCostPct: 8 }, 'en-US')).toBe(
      '8% of base mana',
    );
  });

  it('当为固定消耗时应按显示倍率折算并使用资源名', () => {
    expect(formatSpellPowerCost({ ...base, powerType: 0, powerCost: 120 }, 'zh-CN')).toBe(
      '120法力值',
    );
    expect(formatSpellPowerCost({ ...base, powerType: 1, powerCost: 150 }, 'zh-CN')).toBe('15怒气');
    expect(formatSpellPowerCost({ ...base, powerType: 6, powerCost: 200 }, 'en-US')).toBe(
      '20 Runic Power',
    );
    expect(formatSpellPowerCost({ ...base, powerType: -2, powerCost: 50 }, 'zh-CN')).toBe(
      '50生命值',
    );
  });

  it('当有每秒 / 每级消耗时应追加文案', () => {
    expect(
      formatSpellPowerCost({ ...base, powerType: 0, powerCost: 50, powerPerSecond: 20 }, 'zh-CN'),
    ).toBe('50点法力值，外加每秒20点');
    expect(
      formatSpellPowerCost({ ...base, powerType: 0, powerCost: 50, powerCostPerLevel: 5 }, 'en-US'),
    ).toBe('50 Mana, plus 5 per level');
  });

  it('当资源为快乐值或无消耗时应返回空串', () => {
    expect(formatSpellPowerCost({ ...base, powerType: 4, powerCost: 1000 }, 'zh-CN')).toBe('');
    expect(resolveSpellPowerCost({ ...base, powerType: 4, powerCost: 1000 })).toBeNull();
    expect(formatSpellPowerCost({ ...base, powerType: 0, powerCost: 0 }, 'zh-CN')).toBe('');
  });
});

describe('getSpellSchoolName', () => {
  it('当学派为组合掩码时应按位拆分并连接', () => {
    expect(getSpellSchoolNames(4, 'zh-CN')).toEqual(['火焰']);
    expect(getSpellSchoolNames(20, 'zh-CN')).toEqual(['火焰', '冰霜']);
    expect(getSpellSchoolName(20, 'zh-CN')).toBe('火焰、冰霜');
    expect(getSpellSchoolName(20, 'en-US')).toBe('Fire, Frost');
    expect(getSpellSchoolName(127, 'en-US')).toBe(
      'Physical, Holy, Fire, Nature, Frost, Shadow, Arcane',
    );
    expect(getSpellSchoolName(0, 'zh-CN')).toBe('');
  });
});

describe('getSpellCategoryName', () => {
  it('当查询法术分类时应按语言返回名称且越界返回空串', () => {
    expect(getSpellCategoryName(2, 'zh-CN')).toBe('天赋');
    expect(getSpellCategoryName(3, 'en-US')).toBe('Professions');
    expect(getSpellCategoryName(99, 'zh-CN')).toBe('');
  });
});

describe('getItemSpellTriggerName / getRecipeDifficultyColor', () => {
  it('当查询物品法术槽触发类型时应按语言返回名称且未定义值为空串', () => {
    expect(getItemSpellTriggerName(6, 'zh-CN')).toBe('学习法术');
    expect(getItemSpellTriggerName(1, 'en-US')).toBe('Equip');
    expect(getItemSpellTriggerName(3, 'zh-CN')).toBe('');
    expect(getItemSpellTriggerName(0, 'en-US')).toBe('Use');
  });

  it('当技能处于不同门槛区间时应返回对应配色', () => {
    const thresholds = { orange: 1, yellow: 18, green: 35, gray: 60 };
    expect(getRecipeDifficultyColor(5, thresholds)).toBe('orange');
    expect(getRecipeDifficultyColor(18, thresholds)).toBe('yellow');
    expect(getRecipeDifficultyColor(34, thresholds)).toBe('yellow');
    expect(getRecipeDifficultyColor(35, thresholds)).toBe('green');
    expect(getRecipeDifficultyColor(60, thresholds)).toBe('gray');
  });
});
