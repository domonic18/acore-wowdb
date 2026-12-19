import { describe, expect, it } from 'vitest';

import { entityPreviewSchema, entityPreviewsSchema } from './preview.js';

describe('entityPreviewSchema', () => {
  it('当提供合法 key / mediaType / label 时应解析成功', () => {
    const parsed = entityPreviewSchema.parse({
      key: 'mount/0123456789abcdef0123.png',
      mediaType: 'image/png',
      label: '无敌',
    });
    expect(parsed.key).toBe('mount/0123456789abcdef0123.png');
    expect(parsed.label).toBe('无敌');
  });

  it('当省略 label 时应默认为空串', () => {
    const parsed = entityPreviewSchema.parse({ key: 'pet/abc.png', mediaType: 'image/png' });
    expect(parsed.label).toBe('');
  });

  it.each([
    ['空 key', { key: '', mediaType: 'image/png' }],
    ['不支持的媒体类型', { key: 'a.png', mediaType: 'image/bmp' }],
    ['label 超长', { key: 'a.png', mediaType: 'image/png', label: 'x'.repeat(256) }],
  ])('当 %s 时应拒绝解析', (_name, input) => {
    expect(entityPreviewSchema.safeParse(input).success).toBe(false);
  });

  it('当预览图超过 40 条时应拒绝解析', () => {
    const previews = Array.from({ length: 41 }, (_, i) => ({
      key: `k${i}.png`,
      mediaType: 'image/png' as const,
      label: '',
    }));
    expect(entityPreviewsSchema.safeParse(previews).success).toBe(false);
  });
});
