import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { DbcLayout } from './layouts.js';
import { parseWdbc, type WdbcTable } from './wdbc.js';

export class DbcLayoutError extends Error {
  override readonly name = 'DbcLayoutError';
}

export interface OpenedDbc {
  readonly layout: DbcLayout;
  readonly table: WdbcTable;
  /** 文件内容 SHA-256 前 16 位十六进制，用于记录同步时的 DBC 版本指纹 */
  readonly fingerprint: string;
}

export interface DbcSource {
  open(layout: DbcLayout): Promise<OpenedDbc>;
}

/** 解析并校验 WDBC 文件头与声明布局一致，防客户端版本漂移 */
export function openDbcBuffer(layout: DbcLayout, buffer: Buffer): OpenedDbc {
  const table = parseWdbc(buffer);
  if (
    table.header.fieldCount !== layout.fieldCount ||
    table.header.recordSize !== layout.recordSize
  ) {
    throw new DbcLayoutError(
      `DBC ${layout.name} 布局不匹配：期望 ${layout.fieldCount} 字段 / ${layout.recordSize} 字节，` +
        `实际 ${table.header.fieldCount} 字段 / ${table.header.recordSize} 字节（声明版本 ${layout.build}）`,
    );
  }
  const fingerprint = createHash('sha256').update(buffer).digest('hex').slice(0, 16);
  return { layout, table, fingerprint };
}

export class FileDbcSource implements DbcSource {
  constructor(private readonly dir: string) {}

  async open(layout: DbcLayout): Promise<OpenedDbc> {
    const filePath = join(this.dir, `${layout.name}.dbc`);
    const buffer = await readFile(filePath);
    return openDbcBuffer(layout, buffer);
  }
}

export class InMemoryDbcSource implements DbcSource {
  private readonly files: ReadonlyMap<string, Buffer>;

  constructor(files: ReadonlyMap<string, Buffer> | Readonly<Record<string, Buffer>>) {
    this.files = files instanceof Map ? files : new Map(Object.entries(files));
  }

  open(layout: DbcLayout): Promise<OpenedDbc> {
    const buffer = this.files.get(layout.name) ?? this.files.get(`${layout.name}.dbc`);
    if (!buffer) {
      return Promise.reject(new Error(`内存 DBC 源缺少 ${layout.name}.dbc`));
    }
    try {
      return Promise.resolve(openDbcBuffer(layout, buffer));
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }
}
