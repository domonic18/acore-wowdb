import { quoteIdent, type WowDbClient } from './target-db.js';
import { oldName, shadowName } from './scope.js';

/**
 * 重建影子表：先清理上轮失败残留的 __next / __old，再 `CREATE TABLE … (LIKE … INCLUDING ALL)` 复制基表结构
 * （列、默认值、identity、CHECK、主键与全部索引）。基表必须已由 `wowdb-sync migrate` 创建。
 */
export async function recreateShadowTables(
  db: WowDbClient,
  tables: readonly string[],
): Promise<void> {
  for (const table of tables) {
    await db.execute(`DROP TABLE IF EXISTS ${quoteIdent(shadowName(table))}`);
    await db.execute(`DROP TABLE IF EXISTS ${quoteIdent(oldName(table))}`);
  }
  for (const table of tables) {
    try {
      await db.execute(
        `CREATE TABLE ${quoteIdent(shadowName(table))} (LIKE ${quoteIdent(table)} INCLUDING ALL)`,
      );
    } catch (error) {
      if ((error as { code?: unknown }).code === '42P01') {
        throw new Error(`基表 ${table} 不存在，请先执行 wowdb-sync migrate 建表`, { cause: error });
      }
      throw error;
    }
  }
}

export async function dropShadowTables(db: WowDbClient, tables: readonly string[]): Promise<void> {
  for (const table of tables) {
    await db.execute(`DROP TABLE IF EXISTS ${quoteIdent(shadowName(table))}`);
  }
}
