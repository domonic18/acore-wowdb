import { describe, expect, it } from 'vitest';

import { classifyItemSetType } from './item-set.js';

describe('classifyItemSetType', () => {
  // 真实 ItemSet.dbc 样本：名称、RequiredSkillID、件数、最高部件装等
  it.each([
    ['血藤（裁缝专业 3 件）', 'profession', '血藤', 197, 3, 126],
    ['角斗士（5 件）', 'pvp', '角斗士', 0, 5, 258],
    ['高阶督军的战甲', 'pvp', '高阶督军的战甲', 0, 5, 123],
    ['灵风（T2，装等 90）', 'tier', '灵风', 0, 8, 90],
    ['天灾领主的战甲（T10）', 'tier', '天灾领主的战甲', 0, 5, 264],
    ['奥术师（T1，装等 66）', 'dungeon', '奥术师', 0, 8, 66],
    ['迪菲亚皮甲（5 件低装等）', 'dungeon', '迪菲亚皮甲', 0, 5, 23],
    ['火山（3 件）', 'dungeon', '火山', 0, 3, 62],
    ['雷德双刀（2 件）', 'other', '雷德双刀', 0, 2, 70],
  ])('当 %s 时应归 %s', (_label, expected, nameZh, requiredSkillId, pieceCount, maxItemLevel) => {
    expect(classifyItemSetType({ nameZh, requiredSkillId, pieceCount, maxItemLevel })).toBe(
      expected,
    );
  });
});
