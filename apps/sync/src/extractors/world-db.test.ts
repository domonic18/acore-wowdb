import { describe, expect, it } from 'vitest';

import { encodeWdbc } from '../../tests/helpers/wdbc-builder.js';
import { InMemoryDbcSource } from './dbc/dbc-source.js';
import { extractItemIcons } from './item.extractor.js';
import { assertReadonlySelect } from './world-db.js';

describe('assertReadonlySelect', () => {
  it.each([
    ['普通 SELECT', 'SELECT entry FROM item_template WHERE entry > ?'],
    ['带前导空白与注释', '  -- comment\n/* block */ select 1; '],
  ])('当语句为 %s 时应放行', (_case, sql) => {
    expect(() => assertReadonlySelect(sql)).not.toThrow();
  });

  it.each([
    ['INSERT', 'INSERT INTO item_template VALUES (1)'],
    ['UPDATE', 'UPDATE item_template SET name = "x"'],
    ['DELETE', 'DELETE FROM item_template'],
    ['DROP', 'DROP TABLE item_template'],
    ['多语句注入', 'SELECT 1; DROP TABLE item_template'],
  ])('当语句为 %s 时应拦截', (_case, sql) => {
    expect(() => assertReadonlySelect(sql)).toThrow();
  });
});

describe('extractItemIcons', () => {
  it('当 ItemDisplayInfo 含大写图标名与空主图标时应转小写并回退副图标', async () => {
    const pad18 = Array(18).fill(0);
    const buf = encodeWdbc([
      [100, '', '', '', '', 'INV_Sword_04', '', ...pad18],
      [200, '', '', '', '', '', 'INV_Helm_02', ...pad18],
      [300, '', '', '', '', '', '', ...pad18],
    ]);
    const { iconsByDisplayId, fingerprint } = await extractItemIcons(
      new InMemoryDbcSource({ ItemDisplayInfo: buf }),
    );
    expect(iconsByDisplayId.get(100)).toBe('inv_sword_04');
    expect(iconsByDisplayId.get(200)).toBe('inv_helm_02');
    expect(iconsByDisplayId.has(300)).toBe(false);
    expect(fingerprint).toHaveLength(16);
  });
});
