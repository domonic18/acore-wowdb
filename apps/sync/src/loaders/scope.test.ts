import { CONTENT_TABLES } from '@acore-wowdb/db';
import { describe, expect, it } from 'vitest';

import {
  DICT_SCOPE_TABLES,
  ITEM_SCOPE_TABLES,
  MODEL_SCOPE_TABLES,
  NPC_SCOPE_TABLES,
  OBJECT_SCOPE_TABLES,
  PREVIEW_SCOPE_TABLES,
  QUEST_SCOPE_TABLES,
  SPELL_SCOPE_TABLES,
  VENDOR_SCOPE_TABLES,
  ZONE_SCOPE_TABLES,
} from './scope.js';

/** 尚无任何管道写入的业务表：对应实体接入时从本清单移除并加入某张 *_SCOPE_TABLES，本测试随之收紧 */
const UNSCOPED_CONTENT_TABLES: readonly string[] = [
  'wowdb_item_enchants',
  'wowdb_item_random_enchants',
  'wowdb_scaling_stats',
];

const SCOPED_TABLES: ReadonlySet<string> = new Set<string>([
  ...ITEM_SCOPE_TABLES,
  ...NPC_SCOPE_TABLES,
  ...ZONE_SCOPE_TABLES,
  ...OBJECT_SCOPE_TABLES,
  ...VENDOR_SCOPE_TABLES,
  ...QUEST_SCOPE_TABLES,
  ...SPELL_SCOPE_TABLES,
  ...DICT_SCOPE_TABLES,
  ...MODEL_SCOPE_TABLES,
  ...PREVIEW_SCOPE_TABLES,
]);

describe('切表 scope 覆盖', () => {
  // 新表登记进 CONTENT_TABLES 却忘了挂到任何实体 scope，全量同步后它会永远是空表且不参与切表
  it('当汇总全部实体 scope 时应恰好覆盖 CONTENT_TABLES 减去显式未接入清单', () => {
    const uncovered = CONTENT_TABLES.filter((table) => !SCOPED_TABLES.has(table));
    expect(uncovered).toEqual(UNSCOPED_CONTENT_TABLES);
  });

  it('当某张表接入 scope 后应从未接入清单移除', () => {
    const stale = UNSCOPED_CONTENT_TABLES.filter((table) => SCOPED_TABLES.has(table));
    expect(stale).toEqual([]);
  });

  it('当未接入清单登记表名时应都是真实业务表', () => {
    const unknown = UNSCOPED_CONTENT_TABLES.filter(
      (table) => !(CONTENT_TABLES as readonly string[]).includes(table),
    );
    expect(unknown).toEqual([]);
  });
});
