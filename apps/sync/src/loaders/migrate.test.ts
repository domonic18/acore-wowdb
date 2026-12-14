import { describe, expect, it } from 'vitest';

import { resolveMigrationsDir, splitSqlStatements } from './migrate.js';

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
