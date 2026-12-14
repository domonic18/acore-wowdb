import { describe, expect, it } from 'vitest';

import { tooltipBatchSummarySchema, tooltipPayloadSchema } from './tooltip.js';

const validPayload = {
  key: 'item:49623',
  entityType: 'item',
  id: 49623,
  nameZh: '影之哀伤',
  quality: 4,
  lines: [
    { text: '双手斧', color: '#a335ee' },
    { text: '击中时有机会触发暗影伤害', indent: 1 },
  ],
};

describe('tooltipPayloadSchema', () => {
  it('当载荷合法时应解析成功并补齐可选默认值', () => {
    const parsed = tooltipPayloadSchema.parse(validPayload);

    expect(parsed.nameEn).toBe('');
    expect(parsed.icon).toBe('');
    expect(parsed.lines).toHaveLength(2);
  });

  it.each([
    ['key 格式非法', { ...validPayload, key: 'item-49623' }],
    ['quality 越界', { ...validPayload, quality: 8 }],
    ['id 非正整数', { ...validPayload, id: 0 }],
    ['实体类型不支持', { ...validPayload, entityType: 'mount' }],
    ['行文本缺失', { ...validPayload, lines: [{ color: '#ffffff' }] }],
  ])('当 %s 时应校验失败', (_case, payload) => {
    expect(() => tooltipPayloadSchema.parse(payload)).toThrow();
  });
});

describe('tooltipBatchSummarySchema', () => {
  it('当摘要合法时应解析成功', () => {
    const parsed = tooltipBatchSummarySchema.parse({
      key: 'spell:42995',
      nameZh: '冰冷触摸',
      quality: -1,
    });

    expect(parsed.icon).toBe('');
  });
});
