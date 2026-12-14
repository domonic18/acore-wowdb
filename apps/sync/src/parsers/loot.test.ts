import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  createLootExpander,
  expandLootTemplate,
  LOOT_MAX_DEPTH,
  type ExpandedLootItem,
  type LootEntryInput,
} from './loot.js';

interface LootFixtureCase {
  readonly case: string;
  readonly entries: readonly LootEntryInput[];
  readonly references: Readonly<Record<string, readonly LootEntryInput[]>>;
  readonly expected: readonly ExpandedLootItem[];
}

const FIXTURE_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../tests/fixtures/loot-cases.json',
);
const FIXTURES = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as LootFixtureCase[];

function toReferenceMap(
  record: Readonly<Record<string, readonly LootEntryInput[]>>,
): Map<number, readonly LootEntryInput[]> {
  return new Map(Object.entries(record).map(([key, value]) => [Number(key), value]));
}

describe('expandLootTemplate（黄金样本）', () => {
  it.each(FIXTURES)('当输入为 $case 时应按 AzerothCore 概率语义展开', (fixture) => {
    const result = expandLootTemplate(fixture.entries, toReferenceMap(fixture.references));
    expect(result).toEqual(fixture.expected);
  });
});

describe('expandLootTemplate（边界与防环保护）', () => {
  it('当 Reference 存在循环引用时应终止递归而不死循环', () => {
    const refs = new Map<number, LootEntryInput[]>([
      [
        10,
        [
          {
            item: 0,
            reference: 20,
            chance: 100,
            questRequired: false,
            lootMode: 1,
            groupId: 0,
            minCount: 1,
            maxCount: 1,
          },
          {
            item: 7001,
            reference: 0,
            chance: 50,
            questRequired: false,
            lootMode: 1,
            groupId: 0,
            minCount: 1,
            maxCount: 1,
          },
        ],
      ],
      [
        20,
        [
          {
            item: 0,
            reference: 10,
            chance: 100,
            questRequired: false,
            lootMode: 1,
            groupId: 0,
            minCount: 1,
            maxCount: 1,
          },
          {
            item: 7002,
            reference: 0,
            chance: 25,
            questRequired: false,
            lootMode: 1,
            groupId: 0,
            minCount: 1,
            maxCount: 1,
          },
        ],
      ],
    ]);

    const entries: LootEntryInput[] = [
      {
        item: 0,
        reference: 10,
        chance: 100,
        questRequired: false,
        lootMode: 1,
        groupId: 0,
        minCount: 1,
        maxCount: 1,
      },
    ];

    const result = expandLootTemplate(entries, refs);
    expect(result).toEqual([
      {
        itemId: 7001,
        dropChance: 50,
        minCount: 1,
        maxCount: 1,
        lootMode: 1,
        difficultyTag: '',
        isQuestRequired: false,
        referenceChain: '10',
      },
      {
        itemId: 7002,
        dropChance: 25,
        minCount: 1,
        maxCount: 1,
        lootMode: 1,
        difficultyTag: '',
        isQuestRequired: false,
        referenceChain: '10>20',
      },
    ]);
  });

  it('当 Reference 嵌套超过 MAX_DEPTH 时应在第 8 层之后截断', () => {
    const refs = new Map<number, LootEntryInput[]>();
    // 构造 1 -> 2 -> ... -> 10 的链，每个节点都挂一个物品 8000+depth
    for (let depth = 1; depth <= LOOT_MAX_DEPTH + 2; depth++) {
      refs.set(depth, [
        {
          item: 8000 + depth,
          reference: 0,
          chance: 100,
          questRequired: false,
          lootMode: 1,
          groupId: 0,
          minCount: 1,
          maxCount: 1,
        },
        {
          item: 0,
          reference: depth + 1,
          chance: 100,
          questRequired: false,
          lootMode: 1,
          groupId: 0,
          minCount: 1,
          maxCount: 1,
        },
      ]);
    }

    const entries: LootEntryInput[] = [
      {
        item: 0,
        reference: 1,
        chance: 100,
        questRequired: false,
        lootMode: 1,
        groupId: 0,
        minCount: 1,
        maxCount: 1,
      },
    ];

    const result = expandLootTemplate(entries, refs);
    expect(result.map((row) => row.itemId)).toEqual([
      8001, 8002, 8003, 8004, 8005, 8006, 8007, 8008,
    ]);
    expect(result[result.length - 1]?.referenceChain).toBe('1>2>3>4>5>6>7>8');
  });

  it('当多个模板复用同一 LootExpander 记忆化时应产出一致结果', () => {
    const refs = new Map<number, LootEntryInput[]>([
      [
        900,
        [
          {
            item: 9001,
            reference: 0,
            chance: 25,
            questRequired: false,
            lootMode: 1,
            groupId: 0,
            minCount: 1,
            maxCount: 1,
          },
        ],
      ],
    ]);
    const expander = createLootExpander(refs);
    const refRow = (lootMode: number): LootEntryInput[] => [
      {
        item: 0,
        reference: 900,
        chance: 100,
        questRequired: false,
        lootMode,
        groupId: 0,
        minCount: 1,
        maxCount: 1,
      },
    ];

    const first = expander.expand(refRow(1));
    const second = expander.expand(refRow(1));
    const hardMode = expander.expand(refRow(2));

    expect(first).toEqual(second);
    expect(hardMode[0]?.lootMode).toBe(2);
    expect(hardMode[0]?.dropChance).toBe(25);
  });
});
