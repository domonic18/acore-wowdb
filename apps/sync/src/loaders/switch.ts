import { quoteIdent, type TransactionSql, type WowDbClient } from './target-db.js';
import { oldName, shadowName } from './scope.js';

interface IndexRow {
  readonly indexname: string;
  readonly indexdef: string;
}

/** 去掉索引名与表名后的定义骨架：切表前后的同一逻辑索引据此配对（LIKE 给影子表的索引取的是默认名，带 `__next`） */
export function normalizeIndexDef(indexdef: string): string {
  return indexdef
    .replace(/^CREATE (UNIQUE )?INDEX \S+ ON \S+ USING /i, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

async function readIndexes(tx: TransactionSql, table: string): Promise<IndexRow[]> {
  return tx.query<IndexRow>(
    `SELECT indexname, indexdef FROM pg_indexes
      WHERE schemaname = current_schema() AND tablename = $1`,
    [table],
  );
}

/**
 * identity 列关联的序列名；无 identity 列的表（主键为复合键的 search_index / spawns 等）返回 null。
 * 坑注释：pg_get_serial_sequence 对不存在的列名直接报错而不是返回 NULL，不能写死 'id'，须按 catalog 找出 identity 列
 */
async function readIdentitySequence(tx: TransactionSql, table: string): Promise<string | null> {
  const rows = await tx.query<{ seq: string | null }>(
    `SELECT pg_get_serial_sequence($1, a.attname) AS seq
      FROM pg_attribute a
      WHERE a.attrelid = to_regclass($1) AND a.attnum > 0 AND NOT a.attisdropped AND a.attidentity <> ''`,
    [table],
  );
  const seq = rows[0]?.seq;
  return seq ? seq.slice(seq.lastIndexOf('.') + 1) : null;
}

/**
 * 把 LIKE 复制出的默认索引名改回切表前的原索引名，保持与 DDL 文件一致（索引名属于 schema，全库唯一）。
 * 主键 / 唯一约束的索引随约束改名（PG 会同步底层索引名），普通索引直接改名。
 */
async function restoreIndexNames(
  tx: TransactionSql,
  table: string,
  originalNamesByDef: ReadonlyMap<string, string>,
): Promise<void> {
  for (const row of await readIndexes(tx, table)) {
    const original = originalNamesByDef.get(normalizeIndexDef(row.indexdef));
    if (original === undefined || original === row.indexname) continue;
    const constraints = await tx.query<{ conname: string }>(
      `SELECT conname FROM pg_constraint WHERE conrelid = $1::regclass AND conindid = $2::regclass`,
      [table, row.indexname],
    );
    const constraint = constraints[0];
    if (constraint) {
      await tx.execute(
        `ALTER TABLE ${quoteIdent(table)} RENAME CONSTRAINT ${quoteIdent(constraint.conname)} TO ${quoteIdent(original)}`,
      );
    } else {
      await tx.execute(
        `ALTER INDEX ${quoteIdent(row.indexname)} RENAME TO ${quoteIdent(original)}`,
      );
    }
  }
  const names = (await readIndexes(tx, table)).map((row) => row.indexname).sort();
  const expected = [...originalNamesByDef.values()].sort();
  if (names.join(',') !== expected.join(',')) {
    throw new Error(
      `${table} 切换后索引未复原：${names.join(', ')}（期望 ${expected.join(', ')}）`,
    );
  }
}

/**
 * 单事务原子切换：`ALTER TABLE x RENAME TO x__old` → `x__next` 顶替 → `DROP TABLE x__old`。
 * 提交前在线请求一律阻塞在旧表的锁上，提交后直接读到新表；任一语句失败整体 ROLLBACK，线上表保持原样。
 * 事务内顺手把索引 / identity 序列的 `__next` 默认名改回原名，切完不留影子痕迹。
 */
export async function switchShadowTables(
  db: WowDbClient,
  tables: readonly string[],
): Promise<void> {
  if (tables.length === 0) return;
  await db.withTransaction(async (tx) => {
    // 旧表上的长事务读者最多等 10s，等不到就放弃切换（回滚，线上表原样）
    await tx.execute(`SET LOCAL lock_timeout = '10s'`);
    for (const table of tables) {
      const originals = await readIndexes(tx, table);
      const originalNamesByDef = new Map(
        originals.map((row) => [normalizeIndexDef(row.indexdef), row.indexname] as const),
      );
      const originalSequence = await readIdentitySequence(tx, table);

      await tx.execute(`ALTER TABLE ${quoteIdent(table)} RENAME TO ${quoteIdent(oldName(table))}`);
      await tx.execute(
        `ALTER TABLE ${quoteIdent(shadowName(table))} RENAME TO ${quoteIdent(table)}`,
      );
      await tx.execute(`DROP TABLE ${quoteIdent(oldName(table))}`);

      await restoreIndexNames(tx, table, originalNamesByDef);
      const sequence = await readIdentitySequence(tx, table);
      if (sequence && originalSequence && sequence !== originalSequence) {
        await tx.execute(
          `ALTER SEQUENCE ${quoteIdent(sequence)} RENAME TO ${quoteIdent(originalSequence)}`,
        );
      }
    }
  });
}
