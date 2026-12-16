import { ALL_TABLES } from '@acore-wowdb/db';
import { describe, expect, it } from 'vitest';

import { migrateWowDb, resolveMigrationsDir, splitSqlStatements } from './migrate.js';
import type { WowDbClient } from './target-db.js';

describe('splitSqlStatements', () => {
  it('当 DDL 含注释与多条语句时应去除注释并按分号切分', () => {
    const sql = `
      -- 注释行
      CREATE TABLE a (
        id INT NOT NULL, -- 行尾注释保留不影响
        PRIMARY KEY (id)
      );

      CREATE TABLE b (id INT NOT NULL);
    `;
    expect(splitSqlStatements(sql)).toEqual([
      'CREATE TABLE a (\n        id INT NOT NULL, -- 行尾注释保留不影响\n        PRIMARY KEY (id)\n      )',
      'CREATE TABLE b (id INT NOT NULL)',
    ]);
  });

  it('当 SQL 为空时应返回空数组', () => {
    expect(splitSqlStatements('-- 只有注释\n;\n;')).toEqual([]);
  });
});

describe('resolveMigrationsDir', () => {
  it('当解析 @acore-wowdb/db 包时应定位到 migrations 目录', async () => {
    const dir = resolveMigrationsDir();
    expect(dir).toMatch(/packages\/db\/migrations$/);
    const { readdir } = await import('node:fs/promises');
    const files = await readdir(dir);
    expect(files).toContain('001_content_tables.sql');
    expect(files).toContain('002_sys_tables.sql');
  });
});

describe('migrateWowDb', () => {
  it.each([
    { clause: 'ADD COLUMN', errno: 1060, label: '列已存在' },
    { clause: 'ADD INDEX', errno: 1061, label: '索引已存在' },
  ])('当 $clause 语句因$label（$errno）失败时应幂等跳过而不中断迁移', async ({ clause, errno }) => {
    const { readFile, readdir } = await import('node:fs/promises');
    const dir = resolveMigrationsDir();
    const expectedSkips = (
      await Promise.all(
        (await readdir(dir))
          .filter((file) => file.endsWith('.sql'))
          .map(async (file) => splitSqlStatements(await readFile(`${dir}/${file}`, 'utf8'))),
      )
    )
      .flat()
      .filter((sql) => sql.includes(clause)).length;
    expect(expectedSkips).toBeGreaterThan(0);

    const executed: string[] = [];
    const db = {
      query: async () => ALL_TABLES.map((table) => ({ table_name: table })),
      execute: async (sql: string) => {
        executed.push(sql);
        if (sql.includes(clause)) {
          const error = new Error('Duplicate key name') as Error & { errno: number };
          error.errno = errno;
          throw error;
        }
        return { affectedRows: 0 };
      },
      insertMany: async () => 0,
      close: async () => {},
    } as unknown as WowDbClient;

    const result = await migrateWowDb(db);

    expect(result.skippedExisting).toBe(expectedSkips);
    expect(result.tableCount).toBe(ALL_TABLES.length);
    expect(executed.some((sql) => sql.includes(clause))).toBe(true);
  });
});
