import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  ALL_TABLES,
  CONTENT_TABLES,
  SYS_TABLES,
  isContentTable,
  isSysTable,
  shadowTableName,
} from './tables.js';

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '../migrations');

function readDdl(): { file: string; sql: string }[] {
  return readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((file) => ({ file, sql: readFileSync(join(migrationsDir, file), 'utf8') }));
}

function ddlTableNames(): string[] {
  return readDdl().flatMap(({ sql }) =>
    [...sql.matchAll(/^CREATE TABLE (\w+)/gm)].map((m) => m[1]!),
  );
}

describe('权威表清单', () => {
  it('业务表 38 张、系统控制表 3 张，合计 41 张', () => {
    expect(CONTENT_TABLES).toHaveLength(38);
    expect(SYS_TABLES).toHaveLength(3);
    expect(ALL_TABLES).toHaveLength(41);
  });

  it('两张清单互不重叠且无重复表名', () => {
    const overlap = CONTENT_TABLES.filter((table) =>
      (SYS_TABLES as readonly string[]).includes(table),
    );
    expect(overlap).toEqual([]);
    expect(new Set(ALL_TABLES).size).toBe(ALL_TABLES.length);
  });

  it.each([
    ['业务表统一 wowdb_ 前缀且不含 sys_', CONTENT_TABLES, /^wowdb_(?!sys_)/],
    ['控制表统一 wowdb_sys_ 前缀', SYS_TABLES, /^wowdb_sys_/],
  ] as const)('%s', (_name, tables, pattern) => {
    for (const table of tables) {
      expect(table).toMatch(pattern);
      expect(table).toBe(table.toLowerCase());
    }
  });

  it('isContentTable / isSysTable 按前缀语义判定且不互相误判', () => {
    expect(isContentTable('wowdb_items')).toBe(true);
    expect(isContentTable('wowdb_sys_sync_runs')).toBe(false);
    expect(isSysTable('wowdb_sys_mcp_tokens')).toBe(true);
    expect(isSysTable('wowdb_items')).toBe(false);
    expect(isContentTable('acore_item_template')).toBe(false);
  });

  it('影子表名为业务表追加 __next 后缀', () => {
    expect(shadowTableName('wowdb_items')).toBe('wowdb_items__next');
    expect(shadowTableName('wowdb_search_index')).toBe('wowdb_search_index__next');
  });
});

describe('DDL 与表清单一致性', () => {
  const ddlNames = ddlTableNames();

  it('DDL 恰好声明 41 张表，无重复', () => {
    expect(ddlNames).toHaveLength(41);
    expect(new Set(ddlNames).size).toBe(41);
  });

  it('DDL 表名与清单完全一致（漏表 / 多表都算失败）', () => {
    expect([...ddlNames].sort()).toEqual([...ALL_TABLES].sort());
  });

  it('内容表与控制表分别落在各自的迁移文件中', () => {
    const content = readDdl().find(({ file }) => file.startsWith('001'))!;
    const sys = readDdl().find(({ file }) => file.startsWith('002'))!;
    expect(content.sql).toContain('CREATE TABLE wowdb_items');
    expect(content.sql).not.toContain('CREATE TABLE wowdb_sys_');
    expect(sys.sql).toContain('CREATE TABLE wowdb_sys_sync_runs');
    expect(sys.sql).not.toMatch(/CREATE TABLE wowdb_(?!sys_)/);
  });

  it('每张表都显式声明 InnoDB + utf8mb4，避免落到服务器默认引擎', () => {
    for (const { file, sql } of readDdl()) {
      const tailCount = (
        sql.match(/ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;/g) ?? []
      ).length;
      const tableCount = (sql.match(/^CREATE TABLE /gm) ?? []).length;
      expect(tailCount, file).toBe(tableCount);
    }
  });

  it('索引命名遵循 uk_ / idx_ / ft_ 前缀', () => {
    for (const { file, sql } of readDdl()) {
      for (const match of sql.matchAll(/^\s+(UNIQUE KEY|FULLTEXT KEY|KEY) (\w+)/gm)) {
        const [, kind, name] = match;
        const expected = kind === 'UNIQUE KEY' ? 'uk_' : kind === 'FULLTEXT KEY' ? 'ft_' : 'idx_';
        expect(name!.startsWith(expected), `${file}: ${name}`).toBe(true);
      }
    }
  });
});
