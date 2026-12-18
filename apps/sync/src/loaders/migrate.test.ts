import { ALL_TABLES } from '@acore-wowdb/db';
import { describe, expect, it } from 'vitest';

import {
  adaptFtIndexStatement,
  migrateWowDb,
  resolveMigrationsDir,
  splitSqlStatements,
  type FtIndexMode,
} from './migrate.js';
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

describe('adaptFtIndexStatement', () => {
  const FT_STATEMENT =
    'CREATE INDEX IF NOT EXISTS ft_search_index_name_zh ON wowdb_search_index USING gin (name_zh gin_bigm_ops)';

  it.each<{ mode: FtIndexMode; expected: string | null }>([
    { mode: 'bigm', expected: FT_STATEMENT },
    { mode: 'trgm', expected: FT_STATEMENT.replace('gin_bigm_ops', 'gin_trgm_ops') },
    { mode: 'none', expected: null },
  ])('当 ft_* 索引语句处于 $mode 档时应按档原样 / 换操作符类 / 跳过', ({ mode, expected }) => {
    expect(adaptFtIndexStatement(FT_STATEMENT, mode)).toBe(expected);
  });

  it('当语句不含 bigm 操作符类时应在任何档都原样透传', () => {
    const plain = 'CREATE TABLE IF NOT EXISTS wowdb_items (id bigint NOT NULL)';
    for (const mode of ['bigm', 'trgm', 'none'] as const) {
      expect(adaptFtIndexStatement(plain, mode)).toBe(plain);
    }
  });

  it('当非 ft_* 索引语句携带 bigm 操作符类时应报错而不是静默改写', () => {
    const drifted =
      'CREATE INDEX IF NOT EXISTS idx_search_name ON wowdb_search_index USING gin (name_zh gin_bigm_ops)';
    expect(() => adaptFtIndexStatement(drifted, 'trgm')).toThrow(/预期 ft_\* GIN 索引语句/);
    expect(() => adaptFtIndexStatement(drifted, 'none')).toThrow(/预期 ft_\* GIN 索引语句/);
  });
});

interface MigrateStub {
  readonly db: WowDbClient;
  readonly executed: string[];
  /** pg_roles 探测收到的角色名参数（按调用顺序） */
  readonly roleLookups: unknown[];
}

/** 按 SQL 文本分发的最小桩：pg_extension 扩展探测、pg_roles 授权检查、pg_tables 后检，execute 按 failOn 抛指定 SQLSTATE */
function makeStub(options: {
  /** 已安装扩展，缺省只有 pg_bigm（运营者现状） */
  extensions?: string[];
  appRole?: boolean;
  failOn?: { match: RegExp; code: string };
}): MigrateStub {
  const executed: string[] = [];
  const roleLookups: unknown[] = [];
  const extensions = options.extensions ?? ['pg_bigm'];
  const db = {
    query: async (sql: string, params?: readonly unknown[]) => {
      if (sql.includes('pg_extension')) return extensions.map((extname) => ({ extname }));
      if (sql.includes('pg_roles')) {
        roleLookups.push(params?.[0]);
        return [{ present: options.appRole ?? true }];
      }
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
  return { db, executed, roleLookups };
}

async function countStatements(dir: string): Promise<number> {
  const { readFile, readdir } = await import('node:fs/promises');
  const files = (await readdir(dir)).filter((file) => file.endsWith('.sql')).sort();
  let total = 0;
  for (const file of files)
    total += splitSqlStatements(await readFile(`${dir}/${file}`, 'utf8')).length;
  return total;
}

const RUNTIME = { runtimeRole: 'wowdb_app' } as const;

describe('migrateWowDb', () => {
  it('当目标库为空且 pg_bigm 已安装时应按文件名顺序原样执行全部语句并确认 39 张表齐全', async () => {
    const { db, executed } = makeStub({});
    const result = await migrateWowDb(db, RUNTIME);
    expect(result.files).toEqual(['001_content_tables.sql', '002_sys_tables.sql']);
    expect(result.appliedStatements).toBe(await countStatements(resolveMigrationsDir()));
    expect(result.skippedExisting).toBe(0);
    expect(result.tableCount).toBe(ALL_TABLES.length);
    expect(result.ftIndexMode).toBe('bigm');
    expect(result.skippedFtIndexes).toEqual([]);
    expect(result.ftIndexNote).toBeNull();
    expect(executed[0]).toMatch(/^CREATE TABLE IF NOT EXISTS wowdb_items/);
    expect(executed.filter((statement) => statement.includes('gin_bigm_ops'))).toHaveLength(3);
    expect(executed.some((statement) => /gin_trgm_ops|CREATE EXTENSION/.test(statement))).toBe(
      false,
    );
  });

  it('当后检缺表时应报错并列出缺失表', async () => {
    const { db } = makeStub({});
    const broken = {
      ...db,
      query: async (sql: string) =>
        sql.includes('pg_extension') ? [{ extname: 'pg_bigm' }] : [{ table_name: 'wowdb_items' }],
    } as unknown as WowDbClient;
    await expect(migrateWowDb(broken, RUNTIME)).rejects.toThrow(/迁移后缺少 \d+ 张表：wowdb_/);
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
      const result = await migrateWowDb(db, { migrationsDir: dir, runtimeRole: 'wowdb_app' });
      expect(result.skippedExisting).toBe(1);
      // executed 末尾还有三条给运行时角色的 GRANT，不计入 appliedStatements
      expect(result.appliedStatements).toBe(executed.length - 1 - 3);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('当语句以非幂等 SQLSTATE 失败时应带上文件名中断迁移', async () => {
    const { db } = makeStub({
      failOn: { match: /^CREATE TABLE IF NOT EXISTS wowdb_zones/, code: '42601' },
    });
    await expect(migrateWowDb(db, RUNTIME)).rejects.toThrow(/迁移 001_content_tables\.sql 失败/);
  });

  it('当 pg_bigm 缺失但 pg_trgm 已安装时应把 ft_* 索引的操作符类替换为 gin_trgm_ops 并返回 trgm', async () => {
    const { db, executed } = makeStub({ extensions: ['pg_trgm'] });
    const result = await migrateWowDb(db, RUNTIME);
    expect(result.ftIndexMode).toBe('trgm');
    expect(result.appliedStatements).toBe(await countStatements(resolveMigrationsDir()));
    expect(result.skippedFtIndexes).toEqual([]);
    expect(executed.filter((statement) => statement.includes('gin_trgm_ops'))).toHaveLength(3);
    expect(executed.some((statement) => statement.includes('gin_bigm_ops'))).toBe(false);
    expect(executed.some((statement) => statement.startsWith('CREATE EXTENSION'))).toBe(false);
  });

  it('当 pg_bigm 与 pg_trgm 都未安装且本角色能装扩展时应先建 pg_trgm 再按 trgm 档执行', async () => {
    const { db, executed } = makeStub({ extensions: [] });
    const result = await migrateWowDb(db, RUNTIME);
    expect(result.ftIndexMode).toBe('trgm');
    expect(result.ftIndexNote).toBeNull();
    expect(executed[0]).toBe('CREATE EXTENSION IF NOT EXISTS pg_trgm');
    expect(executed[1]).toMatch(/^CREATE TABLE IF NOT EXISTS wowdb_items/);
    expect(executed.filter((statement) => statement.includes('gin_trgm_ops'))).toHaveLength(3);
  });

  it.each([
    { name: '无权限（42501）', code: '42501' },
    { name: '扩展文件缺失（58P01）', code: '58P01' },
  ])(
    '当两个扩展都未安装且建扩展因$name 失败时应跳过 ft_* 索引、返回 none 并记录原因',
    async ({ code }) => {
      const { db, executed } = makeStub({
        extensions: [],
        failOn: { match: /^CREATE EXTENSION/, code },
      });
      const result = await migrateWowDb(db, RUNTIME);
      expect(result.ftIndexMode).toBe('none');
      expect(result.skippedFtIndexes).toEqual([
        'ft_search_index_name_zh',
        'ft_search_index_name_en',
        'ft_search_index_sub_text_zh',
      ]);
      expect(result.ftIndexNote).toContain(code);
      expect(result.appliedStatements).toBe((await countStatements(resolveMigrationsDir())) - 3);
      expect(result.tableCount).toBe(ALL_TABLES.length);
      expect(result.runtimeGrants).toBe(true);
      expect(executed.some((statement) => /gin_bigm_ops|gin_trgm_ops/.test(statement))).toBe(false);
    },
  );

  it('当运行时角色存在时应在全部 DDL 之后以带引号的标识符授予控制表写权限', async () => {
    const { db, executed } = makeStub({});
    const result = await migrateWowDb(db, RUNTIME);
    expect(result.runtimeGrants).toBe(true);
    const grants = executed.filter((statement) => statement.startsWith('GRANT '));
    expect(grants).toEqual([
      'GRANT INSERT, SELECT, DELETE ON TABLE wowdb_sys_mcp_audit TO "wowdb_app"',
      'GRANT INSERT, SELECT, UPDATE ON TABLE wowdb_sys_mcp_tokens TO "wowdb_app"',
      'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE wowdb_sys_config TO "wowdb_app"',
    ]);
    expect(executed.indexOf(grants[0]!)).toBe(executed.length - 3);
    expect(executed.indexOf('CREATE TABLE IF NOT EXISTS wowdb_sys_mcp_audit')).toBeLessThan(
      executed.indexOf(grants[0]!),
    );
  });

  it('当传入自定义运行时角色时应以该角色探测并授权', async () => {
    const { db, executed, roleLookups } = makeStub({});
    const result = await migrateWowDb(db, { runtimeRole: 'custom_role' });
    expect(result.runtimeGrants).toBe(true);
    expect(roleLookups).toEqual(['custom_role']);
    const grants = executed.filter((statement) => statement.startsWith('GRANT '));
    expect(grants).toHaveLength(3);
    expect(grants.every((statement) => statement.endsWith('TO "custom_role"'))).toBe(true);
  });

  it('当运行时角色不存在时应跳过授权且不中断迁移', async () => {
    const { db, executed } = makeStub({ appRole: false });
    const result = await migrateWowDb(db, RUNTIME);
    expect(result.runtimeGrants).toBe(false);
    expect(result.tableCount).toBe(ALL_TABLES.length);
    expect(executed.some((statement) => statement.startsWith('GRANT '))).toBe(false);
  });

  it('当运行时角色名含非法字符时应在执行任何 DDL 前报错', async () => {
    const { db, executed } = makeStub({});
    await expect(migrateWowDb(db, { runtimeRole: 'wowdb_app; DROP ROLE x' })).rejects.toThrow(
      /非法 SQL 标识符/,
    );
    expect(executed).toHaveLength(0);
  });
});
