import type { Database } from './schema.js';
import type { ALL_TABLES } from './tables.js';

export * from './pg-url.js';
export * from './schema.js';
export * from './tables.js';

/**
 * 编译期守卫：`Database` 的键必须与权威表清单完全一致。
 * DDL 新增表却漏写类型（或反之）时，此处直接编译失败，无需等到运行时查表报错。
 */
type MissingInSchema = Exclude<(typeof ALL_TABLES)[number], keyof Database>;
type MissingInList = Exclude<keyof Database, (typeof ALL_TABLES)[number]>;
export type TableParity = [MissingInSchema, MissingInList] extends [never, never] ? true : never;

const _tableParity: TableParity = true;
void _tableParity;
