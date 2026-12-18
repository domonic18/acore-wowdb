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

/** 去掉 `--` 注释行，供残留扫描与语句计数（头注释里会提到 MySQL 术语） */
function stripComments(sql: string): string {
  return sql.replace(/^--.*$/gm, '');
}

function ddlTableNames(): string[] {
  return readDdl().flatMap(({ sql }) =>
    [...stripComments(sql).matchAll(/^CREATE TABLE IF NOT EXISTS (\w+)/gm)].map((m) => m[1]!),
  );
}

describe('权威表清单', () => {
  it('业务表 35 张、系统控制表 4 张，合计 39 张', () => {
    expect(CONTENT_TABLES).toHaveLength(35);
    expect(SYS_TABLES).toHaveLength(4);
    expect(ALL_TABLES).toHaveLength(39);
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

  it('DDL 恰好声明 39 张表，无重复', () => {
    expect(ddlNames).toHaveLength(39);
    expect(new Set(ddlNames).size).toBe(39);
  });

  it('DDL 表名与清单完全一致（漏表 / 多表都算失败）', () => {
    expect([...ddlNames].sort()).toEqual([...ALL_TABLES].sort());
  });

  it('内容表与控制表分别落在各自的迁移文件中', () => {
    const content = readDdl().find(({ file }) => file.startsWith('001'))!;
    const sys = readDdl().find(({ file }) => file.startsWith('002'))!;
    expect(content.sql).toContain('CREATE TABLE IF NOT EXISTS wowdb_items');
    expect(content.sql).not.toContain('CREATE TABLE IF NOT EXISTS wowdb_sys_');
    expect(sys.sql).toContain('CREATE TABLE IF NOT EXISTS wowdb_sys_sync_runs');
    expect(sys.sql).not.toMatch(/CREATE TABLE IF NOT EXISTS wowdb_(?!sys_)/);
  });

  it('每张表都显式声明 PRIMARY KEY（声明的表才参与影子表 LIKE INCLUDING ALL 复制）', () => {
    for (const { file, sql } of readDdl()) {
      const body = stripComments(sql);
      const tableCount = (body.match(/^CREATE TABLE IF NOT EXISTS /gm) ?? []).length;
      const pkCount = (body.match(/^\s+PRIMARY KEY \(/gm) ?? []).length;
      expect(pkCount, file).toBe(tableCount);
    }
  });

  it('纯 PostgreSQL 方言：无 MySQL 引擎 / 字符集 / 类型残留', () => {
    const mysqlResidue =
      /ENGINE=|utf8mb[34]|UNSIGNED|ENUM\(|AUTO_INCREMENT|TINYINT|DATETIME|CURRENT_TIMESTAMP|COLLATE=|\n\s+(UNIQUE )?KEY |FULLTEXT|MATCH \(|ROW_FORMAT/i;
    for (const { file, sql } of readDdl()) {
      expect(stripComments(sql), file).not.toMatch(mysqlResidue);
    }
  });

  it('枚举列一律 text + 命名 CHECK（ck_<表名去 wowdb_ 前缀>_<列>），无匿名 CHECK', () => {
    for (const { file, sql } of readDdl()) {
      const body = stripComments(sql);
      const tables = [...body.matchAll(/^CREATE TABLE IF NOT EXISTS (\w+)/gm)].map((m) =>
        m[1]!.replace(/^wowdb_(sys_)?/, ''),
      );
      const checks = [...body.matchAll(/\bCHECK \(/g)];
      const named = [...body.matchAll(/\bCONSTRAINT (ck_\w+) CHECK \(/g)];
      expect(named, file).toHaveLength(checks.length);
      for (const [, name] of named) {
        const owner = tables.find((table) => name!.startsWith(`ck_${table}_`));
        expect(owner, `${file}: ${name}`).toBeDefined();
      }
    }
  });

  it('索引命名遵循 uk_ / idx_ / ft_ 前缀，ft_ 必须是 pg_bigm GIN，索引名全库唯一', () => {
    const seen = new Set<string>();
    for (const { file, sql } of readDdl()) {
      const body = stripComments(sql);
      for (const match of body.matchAll(/^CREATE (UNIQUE )?INDEX IF NOT EXISTS (\w+)/gm)) {
        const [, unique, name] = match;
        const label = `${file}: ${name}`;
        if (unique) {
          expect(name!.startsWith('uk_'), label).toBe(true);
        } else if (name!.startsWith('ft_')) {
          const stmt = body.slice(match.index, body.indexOf(';', match.index));
          expect(stmt, label).toContain('USING gin');
          expect(stmt, label).toContain('gin_bigm_ops');
        } else {
          expect(name!.startsWith('idx_'), label).toBe(true);
        }
        // PG 的索引名属于 schema 而非表，重名会在建表 / 切表时直接报错
        expect(seen.has(name!), label).toBe(false);
        seen.add(name!);
      }
    }
  });
});
