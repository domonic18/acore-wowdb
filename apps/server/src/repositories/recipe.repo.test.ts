import { itemRecipesSchema, type RecipeReagent } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { assembleItemRecipes, type RecipeRow } from './recipe.repo.js';

function makeRecipeRow(overrides: Partial<RecipeRow> = {}): RecipeRow {
  return {
    id: 2366,
    name_zh: '熔炼青铜',
    name_en: 'Smelt Bronze',
    rank_zh: '',
    icon: '',
    category_type: 3,
    school_mask: 1,
    spell_level: 5,
    skill_line_id: 186,
    skill_line_name_zh: '炼金术',
    skill_line_name_en: null,
    product_item_id: 2841,
    product_count: 2,
    req_skill_value: 1,
    orange_level: 1,
    yellow_level: 25,
    green_level: 45,
    gray_level: 65,
    ...overrides,
  };
}

describe('assembleItemRecipes', () => {
  it('当物品可被制作且作为材料时应分别输出带材料与不带材料的配方引用', () => {
    const reagents: RecipeReagent[] = [
      {
        itemId: 2840,
        nameZh: '铜锭',
        nameEn: 'Copper Bar',
        icon: 'inv_ingot_02',
        quality: 1,
        count: 1,
      },
      {
        itemId: 3576,
        nameZh: '劣质石头',
        nameEn: 'Rough Stone',
        icon: 'inv_stone_01',
        quality: 0,
        count: 2,
      },
    ];
    const result = assembleItemRecipes(
      [makeRecipeRow()],
      [makeRecipeRow({ id: 2658, skill_line_name_zh: null })],
      new Map([[2366, reagents]]),
    );
    expect(() => itemRecipesSchema.parse(result)).not.toThrow();

    expect(result.craftedBy).toHaveLength(1);
    expect(result.craftedBy[0]).toMatchObject({
      id: 2366,
      nameZh: '熔炼青铜',
      skillLineId: 186,
      skillLineNameZh: '炼金术',
      skillLineNameEn: '',
      reqSkillValue: 1,
      productItemId: 2841,
      productCount: 2,
      orangeLevel: 1,
      yellowLevel: 25,
      greenLevel: 45,
      grayLevel: 65,
    });
    expect(result.craftedBy[0]?.reagents).toEqual(reagents);
    expect(result.reagentFor).toHaveLength(1);
    expect(result.reagentFor[0]).toMatchObject({
      id: 2658,
      skillLineNameZh: '',
      productItemId: 2841,
    });
    expect('reagents' in (result.reagentFor[0] ?? {})).toBe(false);
  });

  it('当无配方时应返回空列表', () => {
    expect(assembleItemRecipes([], [], new Map())).toEqual({ craftedBy: [], reagentFor: [] });
  });
});
