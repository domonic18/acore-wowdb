import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { tooltipPayloadSchema, type ItemDetail, type TooltipLine } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { LruCache } from './cache.service.js';
import {
  TOOLTIP_BATCH_MAX_KEYS,
  buildItemTooltipPayload,
  parseTooltipBatchKeys,
  type TooltipDynamicParams,
} from './tooltip.service.js';

interface TooltipFixtureCase {
  readonly name: string;
  readonly item: ItemDetail;
  readonly params?: TooltipDynamicParams;
  readonly expectedLines: TooltipLine[];
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.resolve(currentDir, '../../tests/fixtures/tooltip-payload-cases.json');
const fixtureCases = JSON.parse(readFileSync(fixturePath, 'utf8')) as TooltipFixtureCase[];

describe('buildItemTooltipPayload', () => {
  it.each(fixtureCases)('当拼装「$name」时应产出精确的结构化 Tooltip 行与 URL', (tc) => {
    const payload = buildItemTooltipPayload(tc.item, 'https://db.example.com/', tc.params);

    expect(() => tooltipPayloadSchema.parse(payload)).not.toThrow();
    expect(payload.key).toBe(`item:${tc.item.id}`);
    expect(payload.url).toBe(`https://db.example.com/item/${tc.item.id}`);
    expect(payload.lines).toEqual(tc.expectedLines);
  });
});

describe('parseTooltipBatchKeys', () => {
  it('当输入合法且含重复键时应去重并返回解析结果', () => {
    expect(parseTooltipBatchKeys('item:49623, spell:42995, item:49623')).toEqual([
      { entityType: 'item', id: 49623 },
      { entityType: 'spell', id: 42995 },
    ]);
  });

  it.each([
    ['空字符串', '   '],
    ['格式非法', 'item-49623'],
    ['实体类型不支持', 'mount:123'],
    ['ID 为 0', 'item:0'],
    ['ID 为负数', 'item:-5'],
    [
      '超过单批 50 个上限',
      Array.from({ length: TOOLTIP_BATCH_MAX_KEYS + 1 }, (_, i) => `item:${i + 1}`).join(','),
    ],
  ])('当 keys 为%s时应抛出 AppError(BAD_REQUEST)', (_label, raw) => {
    expect(() => parseTooltipBatchKeys(raw)).toThrow();
  });
});

describe('LruCache', () => {
  it('当超出容量上限时应淘汰最久未访问条目', () => {
    const cache = new LruCache<string, number>(2);
    cache.set('a', 1);
    cache.set('b', 2);
    expect(cache.get('a')).toBe(1);
    cache.set('c', 3);

    expect(cache.size).toBe(2);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });
});
