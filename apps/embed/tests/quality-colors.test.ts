import { QUALITY_COLORS } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { QUALITY_COLORS as LOCAL_QUALITY_COLORS } from '../src/quality-colors.js';

describe('品质色本地副本', () => {
  it('与 @acore-wowdb/shared 的 QUALITY_COLORS 完全一致', () => {
    expect(LOCAL_QUALITY_COLORS).toEqual(QUALITY_COLORS);
  });
});
