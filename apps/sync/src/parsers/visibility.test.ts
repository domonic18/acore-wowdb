import { CU_FLAGS } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { classifyVisibility, type VisibilityInput } from './visibility.js';

const cases: [string, VisibilityInput, number, string | null][] = [
  [
    '当命名含 [PH] 且无来源时应同时标记占位与不可获取',
    { name: '[PH] 试验坐骑', hasSource: false },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
    'placeholder+unavailable',
  ],
  [
    '当命名含 [DND] 且有来源时应仅标记占位',
    { name: '[DND] 调试用商人', hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    'placeholder',
  ],
  [
    '当副名称含「触发器」时应标记占位',
    { name: '风暴之核', subName: '触发器', hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    'placeholder',
  ],
  [
    '当命名含 TEST 时应标记占位',
    { name: 'TEST Item 001', hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    'placeholder',
  ],
  [
    '当命名为 Monster - 占位武器时应标记占位',
    { name: 'Monster - 1H Axe', hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    'placeholder',
  ],
  [
    '当命名含 zzOLD 时应标记占位',
    { name: 'Sword zzOLD', hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    'placeholder',
  ],
  [
    '当命名含 <UNUSED> 时应标记占位',
    { name: '<UNUSED> Tabard', hasSource: false },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
    'placeholder+unavailable',
  ],
  [
    '当无任何获取来源时应仅标记不可获取',
    { name: '绝版护符', hasSource: false },
    CU_FLAGS.UNAVAILABLE,
    'unavailable',
  ],
  [
    '当命名正常且有来源时应保持零标记',
    { name: '影之哀伤', subName: '萨隆邪铁巨斧', hasSource: true },
    0,
    null,
  ],
];

describe('classifyVisibility', () => {
  it.each(cases)('%s', (_name, input, cuFlags, reason) => {
    expect(classifyVisibility(input)).toEqual({ cuFlags, reason });
  });

  it('当名称为空串且有来源时应保持零标记', () => {
    expect(classifyVisibility({ name: '', subName: null, hasSource: true })).toEqual({
      cuFlags: 0,
      reason: null,
    });
  });
});
