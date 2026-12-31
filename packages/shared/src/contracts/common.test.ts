import { describe, expect, it } from 'vitest';

import { ENTITY_TYPES } from '../constants/game.js';
import { PAGINATION } from '../constants/query.js';
import {
  buildEntityUrl,
  entityDetailPath,
  entityDetailSegment,
  entityListPath,
} from '../utils/routes.js';
import { paginationQuerySchema, positiveIdParamSchema } from './common.js';

describe('paginationQuerySchema', () => {
  it('当未传分页参数时应套用默认值', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('当传入字符串数字时应强制转换为数值', () => {
    expect(paginationQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it.each([
    ['page 小于 1', { page: 0 }],
    ['pageSize 超过上限 50', { pageSize: 51 }],
    ['page 非整数', { page: 1.5 }],
  ])('当 %s 时应校验失败', (_case, query) => {
    expect(() => paginationQuerySchema.parse(query)).toThrow();
  });

  it('当未传分页参数时应套用 PAGINATION 常量默认值', () => {
    expect(PAGINATION).toEqual({ defaultPageSize: 20, maxPageSize: 50 });
    expect(paginationQuerySchema.parse({})).toEqual({
      page: 1,
      pageSize: PAGINATION.defaultPageSize,
    });
    expect(() => paginationQuerySchema.parse({ pageSize: PAGINATION.maxPageSize + 1 })).toThrow();
  });
});

describe('positiveIdParamSchema', () => {
  it.each([['1'], ['49623'], ['999999']])('当传入合法 ID %s 时应转为数值', (raw) => {
    expect(positiveIdParamSchema('物品').parse(raw)).toBe(Number(raw));
  });

  it.each([['0'], ['01'], ['-1'], ['1.5'], ['abc'], [''], ['1e3'], [' 1 ']])(
    '当传入非法 ID %j 时应拒绝并带 label 文案',
    (raw) => {
      const result = positiveIdParamSchema('物品').safeParse(raw);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe('物品 ID 必须为正整数');
      }
    },
  );
});

describe('buildEntityUrl', () => {
  it('当 baseUrl 带尾斜杠时仍应生成单斜杠 URL', () => {
    expect(buildEntityUrl('https://db.example.com/', 'item', 49623)).toBe(
      'https://db.example.com/item/49623',
    );
  });

  it('当实体类型为坐骑时应生成法术页 URL（坐骑详情由法术页承载）', () => {
    expect(buildEntityUrl('https://db.example.com', 'mount', 458)).toBe(
      'https://db.example.com/spell/458',
    );
  });
});

describe('entityDetailPath', () => {
  it('当遍历实体类型时应生成「/路由段/id」且与 entityDetailSegment 前缀一致', () => {
    for (const entityType of ENTITY_TYPES) {
      const path = entityDetailPath(entityType, 1);
      expect(path.startsWith(`${entityDetailSegment(entityType)}/`)).toBe(true);
      expect(path).toMatch(/^\/[a-z-]+\/1$/);
    }
  });

  it('当实体类型为套装时应使用连字符路由段', () => {
    expect(entityDetailPath('item_set', 81)).toBe('/item-set/81');
  });
});

describe('entityListPath', () => {
  it('当遍历实体类型时应生成「/列表段」且互不重复', () => {
    const paths = ENTITY_TYPES.map((entityType) => entityListPath(entityType));
    for (const path of paths) expect(path).toMatch(/^\/[a-z-]+$/);
    expect(new Set(paths).size).toBe(ENTITY_TYPES.length);
  });

  it('当实体类型为坐骑时应指向独立的坐骑列表页', () => {
    expect(entityListPath('mount')).toBe('/mounts');
    expect(entityListPath('item_set')).toBe('/item-sets');
  });
});
