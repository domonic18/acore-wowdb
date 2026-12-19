import { describe, expect, it } from 'vitest';

import { toEntityPreview } from './preview.repo.js';

const ROW = {
  image_key: 'mount/aaaaaaaaaaaaaaaaaaaa.png',
  media_type: 'image/png',
  label: '梦光符文牡鹿',
};

describe('toEntityPreview', () => {
  it('当行字段合法时应映射为 camelCase 预览图条目', () => {
    expect(toEntityPreview(ROW)).toEqual({
      key: ROW.image_key,
      mediaType: 'image/png',
      label: '梦光符文牡鹿',
    });
  });

  it('当 media_type 不在受支持枚举内时应抛错', () => {
    expect(() => toEntityPreview({ ...ROW, media_type: 'image/bmp' })).toThrow();
  });
});
