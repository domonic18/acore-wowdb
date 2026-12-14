import type { WowDbClient } from './target-db.js';
import { oldName, shadowName } from './scope.js';

/**
 * 单语句原子切换：`RENAME TABLE a TO a__old, a__next TO a, ...`，在线请求只会看到切换前或切换后的整表。
 * 随后删除 __old 释放空间；若中途失败，重跑同步会先清理 __old 再重建影子表。
 */
export async function switchShadowTables(
  db: WowDbClient,
  tables: readonly string[],
): Promise<void> {
  if (tables.length === 0) return;
  const pairs = tables
    .map(
      (table) => `\`${table}\` TO \`${oldName(table)}\`, \`${shadowName(table)}\` TO \`${table}\``,
    )
    .join(', ');
  await db.execute(`RENAME TABLE ${pairs}`);
  const oldTables = tables.map((table) => `\`${oldName(table)}\``).join(', ');
  await db.execute(`DROP TABLE ${oldTables}`);
}
