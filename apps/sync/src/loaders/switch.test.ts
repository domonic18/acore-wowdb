import { describe, expect, it } from 'vitest';

import { normalizeIndexDef } from './switch.js';

describe('normalizeIndexDef', () => {
  it('当同一索引分别挂在基表与影子表且取默认名时应归一为相同骨架', () => {
    const original =
      'CREATE UNIQUE INDEX wowdb_items_pkey ON public.wowdb_items USING btree (item_id)';
    const shadow =
      'CREATE UNIQUE INDEX wowdb_items__next_pkey ON public.wowdb_items__next USING btree (item_id)';
    expect(normalizeIndexDef(shadow)).toBe(normalizeIndexDef(original));
    expect(normalizeIndexDef(shadow)).toBe('UNIQUE btree (item_id)');
  });

  it('当索引为普通索引或全文 GIN（pg_bigm / pg_trgm 两档）时应保留方法与操作符类', () => {
    expect(normalizeIndexDef('CREATE INDEX i ON public.t USING btree (a)')).toBe('btree (a)');
    expect(
      normalizeIndexDef(
        'CREATE INDEX ft_search_index_name_zh ON public.wowdb_search_index USING gin (name_zh gin_bigm_ops)',
      ),
    ).toBe('gin (name_zh gin_bigm_ops)');
    expect(
      normalizeIndexDef(
        'CREATE INDEX ft_search_index_name_zh ON public.wowdb_search_index USING gin (name_zh gin_trgm_ops)',
      ),
    ).toBe('gin (name_zh gin_trgm_ops)');
  });

  it('当定义含多余空白时应折叠为单空格', () => {
    expect(normalizeIndexDef('CREATE INDEX i ON public.t USING btree (a,\n   b)  ')).toBe(
      'btree (a, b)',
    );
  });

  it('当索引定义不同时骨架不应相同', () => {
    expect(normalizeIndexDef('CREATE INDEX a ON public.t USING btree (a)')).not.toBe(
      normalizeIndexDef('CREATE INDEX b ON public.t USING btree (b)'),
    );
  });
});
