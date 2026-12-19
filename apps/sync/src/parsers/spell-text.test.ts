import { describe, expect, it } from 'vitest';

import type { SpellDbcTables, SpellRow } from '../extractors/spell.extractor.js';
import {
  BLIZZARD,
  CIRCLE_OF_HEALING,
  CONJURE_FOOD,
  FIREBALL,
  FROSTBOLT,
  FROSTFIRE_BOLT,
  GOLDEN_SPELLS,
  INVISIBILITY,
  RUPTURE,
  SILITHID_EGG,
  makeSpell,
  makeTables,
} from '../../tests/helpers/spell-fixtures.js';
import { parseSpellText, type SpellTextContext } from './spell-text.js';

const tables = makeTables();

interface ParseOptions {
  readonly charLevel?: number;
  readonly spells?: readonly SpellRow[];
  readonly tables?: SpellDbcTables;
}

function parse(spell: SpellRow, raw: string, options: ParseOptions = {}): string {
  const spellsById = new Map<number, SpellRow>(
    [...GOLDEN_SPELLS, ...(options.spells ?? [])].map((row) => [row.id, row] as const),
  );
  const ctx: SpellTextContext = {
    spell,
    tables: options.tables ?? tables,
    spellsById,
    charLevel: options.charLevel,
  };
  return parseSpellText(raw, ctx);
}

describe('parseSpellText · 真实 DBC 黄金样本（zhCN 3.3.5.12340，AoWoW 同口径）', () => {
  it.each([
    {
      name: '火球术',
      spell: FIREBALL,
      desc: '发射一枚火球攻击目标，对其造成16到24点火焰伤害，并在4 秒内造成额外的2点火焰伤害。',
      buff: '每2秒1点火焰伤害。',
    },
    {
      name: '寒冰箭',
      spell: FROSTBOLT,
      desc: '向目标射出一支寒冰箭，对其造成20至22点冰霜伤害，并使其移动速度降低40%，持续5 秒。',
      buff: '移动速度降低40%。',
    },
    {
      name: '治疗之环',
      spell: CIRCLE_OF_HEALING,
      desc: '治疗友方目标及其身边半径15码范围内的最多5名小队或团队成员，恢复347到383点生命值。',
      buff: '',
    },
    {
      name: '霜火之箭',
      spell: FROSTFIRE_BOLT,
      desc: '对敌人施放霜火之箭，造成644至746点霜火伤害，使其移动速度降低40%，并在9 秒内造成60点额外的霜火伤害。这个法术会检查目标的魔法抗性，对其造成抗性较低的那一系法术伤害。',
      buff: '移动速度降低40%。每3秒20点霜火伤害。',
    },
    {
      name: '割裂',
      spell: RUPTURE,
      desc:
        '终结技，使目标在一段时间内受到持续的伤害。根据连击点数和攻击强度决定伤害总量：\n' +
        '   1点：12 秒内(3+4*1+0.01*AP)*6点伤害。\n' +
        '   2点：12 秒内(3+4*2+0.02*AP)*6点伤害。\n' +
        '   3点：12 秒内(3+4*3+0.03*AP)*6点伤害。\n' +
        '   4点：12 秒内(3+4*4+0.04*AP)*6点伤害。\n' +
        '   5点：12 秒内(3+4*5+0.05*AP)*6点伤害。',
      buff: '每2秒因流血受到一次伤害。',
    },
    {
      name: '暴风雪',
      spell: BLIZZARD,
      desc: '破碎的冰块从天而降，在8 秒内对目标区域中的敌人造成288点冰霜伤害。',
      buff: '每0秒36点冰霜伤害。',
    },
    {
      name: '造食术',
      spell: CONJURE_FOOD,
      desc: '用魔法合成20块魔法松饼以供法师和<他/她>的盟友食用。\n\n这些物品会在持有者登出游戏超过15分钟之后消失。',
      buff: '',
    },
    {
      name: '佐拉虫卵',
      spell: SILITHID_EGG,
      desc: '产下1枚佐拉虫卵，这枚虫卵中会孵出一只佐拉巨蜂。',
      buff: '',
    },
    {
      name: '隐形术',
      spell: INVISIBILITY,
      desc: '使施法者在3 秒内保持隐形，每秒降低一定的威胁值。如果你做出任何动作，或者受到任何动作的影响，这个效果就会消失。在隐形状态下，你只能看到其他的隐形目标和那些可以看到隐形单位的人。效果持续20 秒。',
      buff: '正在隐形。',
    },
  ])('当解析「$name」时描述与增益文本应与 AoWoW 一致', ({ spell, desc, buff }) => {
    expect(parse(spell, spell.descriptionZh)).toBe(desc);
    expect(parse(spell, spell.auraDescriptionZh)).toBe(buff);
  });
});

describe('parseSpellText · 等级折算', () => {
  it('当角色等级低于 MaxLevel 时应按该等级叠加成长（火球术 3 级 → 15到23）', () => {
    expect(parse(FIREBALL, '造成$s1点伤害', { charLevel: 3 })).toBe('造成15到23点伤害');
  });

  it('当角色等级低于 BaseLevel 时应按 BaseLevel 计（寒冰箭 1 级 → 18至20）', () => {
    expect(parse(FROSTBOLT, FROSTBOLT.descriptionZh, { charLevel: 1 })).toBe(
      '向目标射出一支寒冰箭，对其造成18至20点冰霜伤害，并使其移动速度降低40%，持续5 秒。',
    );
  });
});

describe('parseSpellText · 普通变量', () => {
  const VARS = makeSpell({
    id: 9001,
    rangeIndex: 5,
    manaCost: 100,
    procChance: 25,
    procCharges: 3,
    manaCostPct: 15,
    maxTargets: 5,
    maxTargetLevel: 77,
    stackAmount: 4,
    effects: [
      {
        amplitude: 1500,
        pointsPerCombo: 7,
        miscValue: 42,
        chainTargets: 3,
        bonusCoefficient: 0.5,
        radiusIndex: 14,
        auraPeriod: 3000,
      },
    ],
  });

  it.each([
    ['$e1', '1500'],
    ['$f1', '0'],
    ['$a1', '8'],
    ['$b1', '7'],
    ['$c', '100'],
    ['$h', '25'],
    ['$i', '5'],
    ['$n', '3'],
    ['$p', '15'],
    ['$q1', '42'],
    ['$r', '40'],
    ['$t1', '3'],
    ['$u', '4'],
    ['$v', '77'],
    ['$x1', '3'],
    ['$bc1', '0'],
  ] as const)('当文本为「%s」时应解析为「%s」', (variable, expected) => {
    expect(parse(VARS, `造成${variable}点`)).toBe(`造成${expected}点`);
  });

  it('当文本为 `$m` / `$M` 时应分别取区间最小值与最大值', () => {
    expect(parse(FIREBALL, '造成$m1至$M1点')).toBe('造成16至24点');
  });

  it('当文本为大写 `$S` 时应与 `$s` 输出一致（`%.1f` 经 abs 后回退为整数，AoWoW 原样）', () => {
    expect(parse(FIREBALL, '造成$S1点')).toBe('造成16到24点');
  });

  it('当周期光环无 AuraPeriod 时应回退 5 秒计算跳数', () => {
    const spell = makeSpell({
      durationIndex: 35,
      effects: [{ effect: 6, dieSides: 1, basePoints: 9 }],
    });
    expect(parse(spell, '造成$o1点')).toBe('造成0点');
  });

  it('当引用其他法术的变量时应取该法术的数值（`$42208s1` → 36）', () => {
    expect(parse(FIREBALL, '每秒$42208s1点')).toBe('每秒36点');
  });

  it('当引用不存在的法术时应移除变量', () => {
    expect(parse(FIREBALL, '造成$9999s1点')).toBe('造成点');
  });

  it('当文本为 `$z` 时应得到旅店占位', () => {
    expect(parse(FIREBALL, '在$z休息')).toBe('在<旅店>休息');
  });

  describe('运算符形式 `$/10;s1` / `$5/2;s1`', () => {
    // BaseLevel = 80 使 RPPL 成长恒为 0，只观察运算符对基础值的作用
    const OP = makeSpell({
      id: 5,
      baseLevel: 80,
      effects: [{ effect: 2, dieSides: 0, basePoints: 100 }],
    });

    it.each([
      ['$/4;s1', '25'],
      ['$+10;s1', '110'],
      ['$-10;s1', '90'],
      ['$*2;s1', '200'],
      ['$42208/2;m1', '18'],
    ] as const)('当文本为「%s」时应先对基础值与成长施加运算再取值', (text, expected) => {
      expect(parse(OP, `造成${text}点`)).toBe(`造成${expected}点`);
    });

    it('当运算符带法术 ID 时应切换到目标法术', () => {
      expect(parse(FIREBALL, '造成$5/2;s1点', { spells: [OP] })).toBe('造成50点');
    });

    it('当区间两端不等时应保留区间展示', () => {
      expect(parse(FIREBALL, '造成$/4;s1点')).toBe('造成3到5点');
    });
  });
});

describe('parseSpellText · 公式', () => {
  it.each([
    ['${$min(5,$m1)}', '5'],
    ['${$gt(2,3)}', ''],
    ['${$min(5,$ap)}', 'MIN(5,AP)'],
    ['${1/3}.2', '0.33'],
    ['${1.55}', '2'],
    ['${$d+1}', '5'],
    ['${$d/2}', '2'],
    ['${${1/3}.2}', '0'],
    ['${$abs(-7)}', '7'],
    ['${$clamp(11,0,10)}', '10'],
    ['${2+3*4}', '14'],
    ['${(2+3)*4}', '20'],
    ['${7%4}', '3'],
    ['${$42208m1*8}', '288'],
    ['${1+$pl}', '1+等级'],
    ['${1+$PL}', '1+等级'],
    ['${1+$ar}', '1+护甲'],
    ['${1+$AR}', '1+护甲'],
    ['${1+$STR}', '1+STR'],
    ['${1+$str}', '1+STR'],
    ['${1+$mw}', '1+mw'],
    ['${1+$Str}', '1+<UNK: $Str>'],
  ] as const)('当公式为「%s」时应得到「%s」', (formula, expected) => {
    expect(parse(FIREBALL, `X${formula}Y`)).toBe(`X${expected}Y`);
  });
});

describe('parseSpellText · 条件分支', () => {
  it.each([
    ['$?1[是][否]', '是'],
    ['$?0[是][否]', '否'],
    ['$?2-2[是][否]', '否'],
    ['$?!s123[是][否]', '是'],
    ['$?(s123)[是][否]', '否'],
    ['$?a123[是][否]', '否'],
    ['$?s1[A]s2[B][C]', 'B'],
    ['$?1[A]0[B][C]', 'A'],
    ['$?s1[$?s2[A][B]][C]', 'C'],
    ['$?s1[A][$?s2[B][C]]', 'C'],
  ] as const)('当条件为「%s」时应取「%s」', (text, expected) => {
    expect(parse(FIREBALL, `X${text}Y`)).toBe(`X${expected}Y`);
  });

  it('当条件缺少假分支（括号不闭合）时应清空其后文本（AoWoW 原样）', () => {
    expect(parse(FIREBALL, 'X$?s1[A]Y')).toBe('X');
  });
});

describe('parseSpellText · 描述变量表', () => {
  it('当变量自引用其他变量时应迭代展开（`$b=${$<a>*2}` → 4）', () => {
    const vars = makeTables({ descriptionVariables: new Map([[1, '$a=${1+1}\r\n$b=${$<a>*2}']]) });
    expect(parse(makeSpell({ descriptionVariablesId: 1 }), '持续$<b>秒', { tables: vars })).toBe(
      '持续4秒',
    );
  });

  it('当变量值含条件时应先取假分支再代入（`$dur=$?s54818[${8}][${6}]` → 6）', () => {
    expect(parse(makeSpell({ descriptionVariablesId: 165 }), '持续$<dur>秒')).toBe('持续6秒');
  });
});

describe('parseSpellText · 单复数与性别', () => {
  it.each([
    [1, '个'],
    [2, '枚'],
    [5, '枚'],
    [11, '枚'],
    [21, '枚'],
    [101, '枚'],
  ] as const)('当数量为 %i 时 `$l个:枚;` 应取「%s」', (count, expected) => {
    expect(parse(FIREBALL, `${count}$l个:枚;`)).toBe(`${count}${expected}`);
  });

  it('当 `$l` 携带三段时应只保留前两段（AoWoW 第 4 步重写后再按单复数处理）', () => {
    expect(parse(FIREBALL, '1$l个:枚:许; 5$l个:枚:许;')).toBe('1个 5枚');
  });

  it.each([
    [1, '个'],
    [2, '枚'],
    [5, '许'],
    [11, ''],
    [12, ''],
    [14, ''],
    [21, '个'],
    [22, '枚'],
    [25, '许'],
  ] as const)('当数量为 %i 时三段式 `$|个:枚:许;` 应按俄语规则取「%s」', (count, expected) => {
    expect(parse(FIREBALL, `${count}$|个:枚:许;`)).toBe(`${count}${expected}`);
  });

  it('当使用大写 `$L` 时应同样识别', () => {
    expect(parse(FIREBALL, '1$L个:枚; 2$L个:枚;')).toBe('1个 2枚');
  });
});

describe('parseSpellText · 标记、颜色与换行', () => {
  it.each([
    ['', ''],
    ['[]', ''],
    ['|cff71d5ff火焰|r伤害', '火焰伤害'],
    ['第一行\r\n第二行', '第一行\n第二行'],
    ['提高$AP', '提高$AP'],
    ['$$ Do not translate', '$$ Do not translate'],
  ] as const)('当文本为「%s」时应得到「%s」', (raw, expected) => {
    expect(parse(FIREBALL, raw)).toBe(expected);
  });
});
