import { CU_FLAGS } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import {
  classifyCreatureVisibility,
  classifyObjectVisibility,
  classifyVisibility,
  type CreatureVisibilityInput,
  type ObjectVisibilityInput,
  type VisibilityInput,
  type VisibilityReason,
} from './visibility.js';

const cases: [string, VisibilityInput, number, VisibilityReason[]][] = [
  [
    '当命名含 [PH] 且无来源时应同时标记占位与不可获取',
    { name: '[PH] 试验坐骑', hasSource: false },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
    ['placeholder', 'unavailable'],
  ],
  [
    '当命名含 [DND] 且有来源时应仅标记占位',
    { name: '[DND] 调试用商人', hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['placeholder'],
  ],
  [
    '当副名称含「触发器」时应标记占位',
    { name: '风暴之核', subName: '触发器', hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['placeholder'],
  ],
  [
    '当命名含 TEST 时应标记占位',
    { name: 'TEST Item 001', hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['placeholder'],
  ],
  [
    '当命名为 Monster - 占位武器时应标记占位',
    { name: 'Monster - 1H Axe', hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['placeholder'],
  ],
  [
    '当命名含 zzOLD 时应标记占位',
    { name: 'Sword zzOLD', hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['placeholder'],
  ],
  [
    '当命名含 <UNUSED> 时应标记占位',
    { name: '<UNUSED> Tabard', hasSource: false },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
    ['placeholder', 'unavailable'],
  ],
  [
    '当无任何获取来源时应仅标记不可获取',
    { name: '绝版护符', hasSource: false },
    CU_FLAGS.UNAVAILABLE,
    ['unavailable'],
  ],
  [
    '当命名正常且有来源时应保持零标记',
    { name: '影之哀伤', subName: '萨隆邪铁巨斧', hasSource: true },
    0,
    [],
  ],
  [
    '当物品带弃用位且有来源时应同时标记禁用与排除列表',
    { name: 'deprecated测试装', hasSource: true, deprecated: true },
    CU_FLAGS.SERVER_DISABLED | CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['server-disabled'],
  ],
  [
    '当物品带弃用位且无来源时应叠加不可获取',
    { name: 'MONSTER - 弃用占位', hasSource: false, deprecated: true },
    CU_FLAGS.SERVER_DISABLED | CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
    ['placeholder', 'unavailable', 'server-disabled'],
  ],
];

describe('classifyVisibility', () => {
  it.each(cases)('%s', (_name, input, cuFlags, reasons) => {
    expect(classifyVisibility(input)).toEqual({ cuFlags, reasons });
  });

  it('当名称为空串且有来源时应保持零标记', () => {
    expect(classifyVisibility({ name: '', subName: null, hasSource: true })).toEqual({
      cuFlags: 0,
      reasons: [],
    });
  });
});

const creatureCases: [string, CreatureVisibilityInput, number, string[]][] = [
  [
    '当为触发器生物且有来源时应仅标记排除列表',
    { name: '风暴之核', hasSource: true, isTrigger: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['trigger'],
  ],
  [
    '当为触发器且无任何来源时应同时标记排除与不可获取',
    { name: '风暴之核', hasSource: false, isTrigger: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
    ['trigger', 'unavailable'],
  ],
  [
    '当命名含 [PH] 时应标记占位',
    { name: '[PH] 测试守卫', hasSource: true, isTrigger: false },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['placeholder'],
  ],
  [
    '当既是触发器又是占位命名时应叠加两个原因',
    { name: '[DND] 触发器', hasSource: true, isTrigger: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['trigger', 'placeholder'],
  ],
  [
    '当无刷新点与掉落时应仅标记不可获取',
    { name: '绝版训练假人', hasSource: false, isTrigger: false },
    CU_FLAGS.UNAVAILABLE,
    ['unavailable'],
  ],
  [
    '当命名正常且有来源时应保持零标记',
    { name: '巫妖王', subName: '冰冠堡垒', hasSource: true, isTrigger: false },
    0,
    [],
  ],
];

describe('classifyCreatureVisibility', () => {
  it.each(creatureCases)('%s', (_name, input, cuFlags, reasons) => {
    expect(classifyCreatureVisibility(input)).toEqual({ cuFlags, reasons });
  });
});

const objectCases: [string, ObjectVisibilityInput, number, string[]][] = [
  [
    '当为门 / 按钮 / 陷阱等场景机制类型时应排除列表',
    { name: '铁炉堡大门', type: 0, hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['type'],
  ],
  ['当为箱子且有刷新点时应保持零标记', { name: '保险箱', type: 3, hasSource: true }, 0, []],
  ['当为钓鱼池时应保持零标记', { name: '浮出的鱼群', type: 25, hasSource: true }, 0, []],
  [
    '当名称为空时应按占位处理并排除列表',
    { name: '', type: 10, hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['placeholder'],
  ],
  [
    '当命名含 [DND] 时应标记占位',
    { name: '[DND] 测试箱子', type: 3, hasSource: true },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    ['placeholder'],
  ],
  [
    '当无刷新点且无掉落时应仅标记不可获取',
    { name: '被遗忘的宝箱', type: 3, hasSource: false },
    CU_FLAGS.UNAVAILABLE,
    ['unavailable'],
  ],
  [
    '当既是未列类型又无来源时应叠加两个原因',
    { name: '摄像机', type: 13, hasSource: false },
    CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
    ['type', 'unavailable'],
  ],
];

describe('classifyObjectVisibility', () => {
  it.each(objectCases)('%s', (_name, input, cuFlags, reasons) => {
    expect(classifyObjectVisibility(input)).toEqual({ cuFlags, reasons });
  });
});
