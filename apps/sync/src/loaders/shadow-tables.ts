import type { WowDbClient } from './target-db.js';
import { oldName, shadowName } from './scope.js';

/**
 * 重建影子表：先清理上轮失败残留的 __next / __old，再 `CREATE TABLE ... LIKE` 复制基表结构。
 * 基表必须已由 `wowdb-sync migrate` 创建。
 */
export async function recreateShadowTables(
  db: WowDbClient,
  tables: readonly string[],
): Promise<void> {
  for (const table of tables) {
    await db.execute(`DROP TABLE IF EXISTS \`${shadowName(table)}\``);
    await db.execute(`DROP TABLE IF EXISTS \`${oldName(table)}\``);
  }
  for (const table of tables) {
    try {
      await db.execute(`CREATE TABLE \`${shadowName(table)}\` LIKE \`${table}\``);
    } catch (error) {
      const errno = (error as { errno?: number }).errno;
      if (errno === 1146) {
        throw new Error(`基表 ${table} 不存在，请先执行 wowdb-sync migrate 建表`, { cause: error });
      }
      throw error;
    }
  }
}

export async function dropShadowTables(db: WowDbClient, tables: readonly string[]): Promise<void> {
  for (const table of tables) {
    await db.execute(`DROP TABLE IF EXISTS \`${shadowName(table)}\``);
  }
}
