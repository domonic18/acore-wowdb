import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { FULL_ENTITY_ORDER, SYNC_ENTITIES } from './entities.js';

describe('sync entities', () => {
  it('当列出支持实体时应与全量固定顺序包含同一组实体', () => {
    expect([...SYNC_ENTITIES].sort()).toEqual([...FULL_ENTITY_ORDER].sort());
  });

  it('当 sync.yml 全量同步时应使用 FULL_ENTITY_ORDER 的固定顺序', () => {
    const workflow = readFileSync(
      new URL('../../../../.github/workflows/sync.yml', import.meta.url),
      'utf8',
    );
    expect(workflow).toContain(`full --entities ${FULL_ENTITY_ORDER.join(',')}`);
  });
});
