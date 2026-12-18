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

interface MigrateStub {
  readonly db: WowDbClient;
  readonly executed: string[];
}

/** 按 SQL 文本分发的最小桩：pg_extension 前置检查、pg_roles 授权检查、pg_tables 后检，execute 按 failOn 抛指定 SQLSTATE */
function makeStub(options: {
  bigm?: boolean;
  appRole?: boolean;
  failOn?: { match: RegExp; code: string };
}): MigrateStub {
  const executed: string[] = [];
  const db = {
    query: async (sql: string) => {
      if (sql.includes('pg_extension')) return [{ present: options.bigm ?? true }];
      if (sql.includes('pg_roles')) return [{ present: options.appRole ?? true }];
      if (sql.includes('pg_tables')) return ALL_TABLES.map((table) => ({ table_name: table }));
      throw new Error(`migrate 不应执行其它查询：${sql}`);
    },
    execute: async (sql: string) => {
      executed.push(sql);
      if (options.failOn?.match.test(sql)) {
        throw Object.assign(new Error(options.failOn.code), { code: options.failOn.code });
      }
      return { rowCount: 0 };
    },
    insertMany: async () => 0,
    withTransaction: async () => {
      throw new Error('migrate 不走事务');
    },
    close: async () => undefined,
  } as unknown as WowDbClient;
  return { db, executed };
}

async function countStatements(dir: string): Promise<number> {
  const { readFile, readdir } = await import('node:fs/promises');
  const files = (await readdir(dir)).filter((file) => file.endsWith('.sql')).sort();
  let total = 0;
  for (const file of files)
    total += splitSqlStatements(await readFile(`${dir}/${file}`, 'utf8')).length;
  return total;
}

describe('migrateWowDb', () => {
  it('当目标库为空且 pg_bigm 已安装时应按文件名顺序执行全部语句并确认 39 张表齐全', async () => {
    const { db, executed } = makeStub({});
    const result = await migrateWowDb(db);
    expect(result.files).toEqual(['001_content_tables.sql', '002_sys_tables.sql']);
    expect(result.appliedStatements).toBe(await countStatements(resolveMigrationsDir()));
    expect(result.skippedExisting).toBe(0);
    expect(result.tableCount).toBe(ALL_TABLES.length);
    expect(executed[0]).toMatch(/^CREATE TABLE IF NOT EXISTS wowdb_items/);
  });

  it('当后检缺表时应报错并列出缺失表', async () => {
    const { db } = makeStub({});
    const broken = {
      ...db,
      query: async (sql: string) =>
        sql.includes('pg_extension') ? [{ present: true }] : [{ table_name: 'wowdb_items' }],
    } as unknown as WowDbClient;
    await expect(migrateWowDb(broken)).rejects.toThrow(/迁移后缺少 \d+ 张表：wowdb_/);
  });

  it.each([
    { name: '表已存在（42P07）', match: /^CREATE TABLE IF NOT EXISTS wowdb_items /, code: '42P07' },
    {
      name: '索引已存在（42712）',
      match: /^CREATE UNIQUE INDEX IF NOT EXISTS uk_items/,
      code: '42712',
    },
    { name: '列已存在（42701）', match: /^ALTER TABLE wowdb_items ADD COLUMN/, code: '42701' },
  ])('当语句因$name 失败时应幂等跳过而不中断迁移', async ({ match, code }) => {
    const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = await mkdtemp(join(tmpdir(), 'wowdb-migrate-'));
    try {
      await writeFile(
        join(dir, '001_test.sql'),
        `CREATE TABLE IF NOT EXISTS wowdb_items (id bigint NOT NULL, PRIMARY KEY (id));
         ALTER TABLE wowdb_items ADD COLUMN IF NOT EXISTS note text;
         CREATE UNIQUE INDEX IF NOT EXISTS uk_items_id ON wowdb_items (id);\n`,
      );
      const { db, executed } = makeStub({ failOn: { match, code } });
      const result = await migrateWowDb(db, dir);
      expect(result.skippedExisting).toBe(1);
      // executed 末尾还有三条给 wowdb_app 的 GRANT，不计入 appliedStatements
      expect(result.appliedStatements).toBe(executed.length - 1 - 3);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('当语句以非幂等 SQLSTATE 失败时应带上文件名中断迁移', async () => {
    const { db } = makeStub({
      failOn: { match: /^CREATE TABLE IF NOT EXISTS wowdb_zones/, code: '42601' },
    });
    await expect(migrateWowDb(db)).rejects.toThrow(/迁移 001_content_tables\.sql 失败/);
  });

  it('当目标库缺少 pg_bigm 时应在执行任何 DDL 前报错', async () => {
    const { db, executed } = makeStub({ bigm: false });
    await expect(migrateWowDb(db)).rejects.toThrow(/缺少 pg_bigm 扩展/);
    expect(executed).toHaveLength(0);
  });

  it('当运行时角色 wowdb_app 存在时应在全部 DDL 之后授予控制表写权限', async () => {
    const { db, executed } = makeStub({});
    const result = await migrateWowDb(db);
    expect(result.runtimeGrants).toBe(true);
    const grants = executed.filter((statement) => statement.startsWith('GRANT '));
    expect(grants).toEqual([
      'GRANT INSERT, SELECT, DELETE ON TABLE wowdb_sys_mcp_audit TO wowdb_app',
      'GRANT INSERT, SELECT, UPDATE ON TABLE wowdb_sys_mcp_tokens TO wowdb_app',
      'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE wowdb_sys_config TO wowdb_app',
    ]);
    expect(executed.indexOf(grants[0]!)).toBe(executed.length - 3);
    expect(executed.indexOf('CREATE TABLE IF NOT EXISTS wowdb_sys_mcp_audit')).toBeLessThan(
      executed.indexOf(grants[0]!),
    );
  });

  it('当运行时角色 wowdb_app 不存在时应跳过授权且不中断迁移', async () => {
    const { db, executed } = makeStub({ appRole: false });
    const result = await migrateWowDb(db);
    expect(result.runtimeGrants).toBe(false);
    expect(result.tableCount).toBe(ALL_TABLES.length);
    expect(executed.some((statement) => statement.startsWith('GRANT '))).toBe(false);
  });
});
