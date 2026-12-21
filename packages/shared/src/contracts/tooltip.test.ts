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
    ['iconUrl 非 http(s)', { ...validPayload, iconUrl: 'javascript:alert(1)' }],
    ['iconUrl 超长', { ...validPayload, iconUrl: `https://x.com/${'a'.repeat(300)}.webp` }],
    ['right 不是 text 的后缀', { ...validPayload, lines: [{ text: '双手  斧', right: '剑' }] }],
    ['small 不是 text 的后缀', { ...validPayload, lines: [{ text: '爆击 114', small: '2.48%' }] }],
    [
      'parts 拼接不等于 text',
      { ...validPayload, lines: [{ text: '职业：战士', parts: [{ text: '职业：' }] }] },
    ],
    [
      'parts 超过 12 段',
      {
        ...validPayload,
        lines: [{ text: 'x', parts: Array.from({ length: 13 }, () => ({ text: 'x' })) }],
      },
    ],
    ['copper 为负', { ...validPayload, lines: [{ text: '卖价：1金', copper: -1 }] }],
    ['socket 颜色未知', { ...validPayload, lines: [{ text: '红色插槽', socket: 'green' }] }],
  ])('当 %s 时应校验失败', (_case, payload) => {
    expect(() => tooltipPayloadSchema.parse(payload)).toThrow();
  });

  it('当行带结构化可选字段且满足不变量时应解析成功并原样保留', () => {
    const parsed = tooltipPayloadSchema.parse({
      ...validPayload,
      iconUrl: 'https://assets.example.com/icons/inv_axe_97.webp',
      lines: [
        { text: '双手  斧', right: '斧' },
        {
          text: '装备：使你的爆击等级提高 114 点。（2.48% @ 等级 80）',
          small: '（2.48% @ 等级 80）',
        },
        { text: '卖价：50金47银62铜', copper: 504762 },
        { text: '红色插槽', socket: 'red' },
        {
          text: '职业：战士、圣骑士',
          parts: [
            { text: '职业：' },
            { text: '战士', color: '#c79c6e' },
            { text: '、' },
            { text: '圣骑士', color: '#f58cba' },
          ],
        },
        { text: '' },
      ],
    });

    expect(parsed.iconUrl).toBe('https://assets.example.com/icons/inv_axe_97.webp');
    expect(parsed.lines[0]?.right).toBe('斧');
    expect(parsed.lines[1]?.small).toBe('（2.48% @ 等级 80）');
    expect(parsed.lines[2]?.copper).toBe(504762);
    expect(parsed.lines[3]?.socket).toBe('red');
    expect(parsed.lines[4]?.parts).toHaveLength(4);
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
