import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { ALL_TABLES } from './tables.js';

const srcDir = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(srcDir, '../migrations');

/** 每张表在 CREATE TABLE 内声明的列名（DDL 顺序）：列行是「两空格 + 小写 snake_case 名 + 类型」，表级约束行以大写关键字开头 */
function ddlColumns(): Map<string, string[]> {
  const columns = new Map<string, string[]>();
  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const sql = readFileSync(join(migrationsDir, file), 'utf8').replace(/^--.*$/gm, '');
    for (const match of sql.matchAll(/^CREATE TABLE IF NOT EXISTS (\w+) \(\n([\s\S]*?)^\);/gm)) {
      const names = [...match[2]!.matchAll(/^ {2}([a-z][a-z0-9_]*)\s+\S/gm)].map((m) => m[1]!);
      columns.set(match[1]!, names);
    }
  }
  return columns;
}

/** 每张表在 schema.ts 对应接口里的属性名：先从 Database 聚合取表名 → 接口名，再抽接口体的 `  name: type;` 行 */
function schemaColumns(): Map<string, string[]> {
  const source = readFileSync(join(srcDir, 'schema.ts'), 'utf8');
  const databaseBody = /^export interface Database \{\n([\s\S]*?)^\}/m.exec(source)?.[1] ?? '';
  const columns = new Map<string, string[]>();
  for (const [, table, interfaceName] of databaseBody.matchAll(/^ {2}(\w+): (\w+);/gm)) {
    const pattern = new RegExp(`^export interface ${interfaceName} \\{\\n([\\s\\S]*?)^\\}`, 'm');
    const body = pattern.exec(source)?.[1] ?? '';
    columns.set(
      table!,
      [...body.matchAll(/^ {2}([a-z][a-z0-9_]*):/gm)].map((m) => m[1]!),
    );
  }
  return columns;
}

describe('schema.ts ↔ DDL 列集一致性', () => {
  const ddl = ddlColumns();
  const schema = schemaColumns();

  it('当解析 DDL 与 schema.ts 时应覆盖全部 39 张表且每表都抽到列', () => {
    expect([...ddl.keys()].sort()).toEqual([...ALL_TABLES].sort());
    expect([...schema.keys()].sort()).toEqual([...ALL_TABLES].sort());
    for (const table of ALL_TABLES) {
      expect(ddl.get(table)?.length, table).toBeGreaterThan(0);
      expect(schema.get(table)?.length, table).toBeGreaterThan(0);
    }
  });

  // 列集只在 migrations/*.sql 与 schema.ts 各写一份：漏改任一侧，server 的 Kysely 类型就会与真实表结构漂移
  it.each([...ALL_TABLES])('当比对 %s 的列时应与 schema.ts 接口属性完全一致', (table) => {
    expect(ddl.get(table), `${table}: DDL 列`).toEqual(schema.get(table));
  });
});
