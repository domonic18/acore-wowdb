import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { DBC_LAYOUTS, type DbcLayout } from './layouts.js';
import { DbcLayoutError, openDbcBuffer } from './dbc-source.js';
import { WdbcFormatError } from './wdbc.js';

export type DbcCheckStatus = 'ok' | 'missing' | 'invalid' | 'mismatch';

export type DbcCheckReport =
  | {
      readonly name: string;
      readonly status: 'ok';
      readonly filePath: string;
      readonly recordCount: number;
      /** 内容 SHA-256 前 16 位，与 sync_runs.dbc_fingerprint 同口径 */
      readonly fingerprint: string;
    }
  | {
      readonly name: string;
      readonly status: Exclude<DbcCheckStatus, 'ok'>;
      readonly filePath: string;
      readonly detail: string;
    };

export interface DbcCheckSummary {
  readonly dir: string;
  readonly total: number;
  readonly passed: number;
  readonly missing: number;
  readonly invalid: number;
  readonly mismatch: number;
}

function isErrno(error: unknown, code: string): boolean {
  return (error as { code?: string } | null)?.code === code;
}

/**
 * 逐布局校验目录内 `<name>.dbc`：missing（文件不存在，文件名大小写须与布局名一致）/
 * invalid（不是 WDBC 或长度不符）/ mismatch（字段数 / 记录长度与 3.3.5.12340 布局不符，客户端版本漂移）。
 */
export async function checkDbcDir(
  dir: string,
  layouts: readonly DbcLayout[] = DBC_LAYOUTS,
): Promise<DbcCheckReport[]> {
  return Promise.all(
    layouts.map(async (layout): Promise<DbcCheckReport> => {
      const filePath = join(dir, `${layout.name}.dbc`);
      let buffer: Buffer;
      try {
        buffer = await readFile(filePath);
      } catch (error) {
        if (isErrno(error, 'ENOENT')) {
          return { name: layout.name, status: 'missing', filePath, detail: '文件不存在' };
        }
        throw error;
      }
      try {
        const opened = openDbcBuffer(layout, buffer);
        return {
          name: layout.name,
          status: 'ok',
          filePath,
          recordCount: opened.table.rowCount,
          fingerprint: opened.fingerprint,
        };
      } catch (error) {
        if (error instanceof DbcLayoutError) {
          return { name: layout.name, status: 'mismatch', filePath, detail: error.message };
        }
        if (error instanceof WdbcFormatError) {
          return { name: layout.name, status: 'invalid', filePath, detail: error.message };
        }
        throw error;
      }
    }),
  );
}

export function summarizeDbcCheck(
  dir: string,
  reports: readonly DbcCheckReport[],
): DbcCheckSummary {
  const count = (status: DbcCheckStatus): number =>
    reports.filter((report) => report.status === status).length;
  return {
    dir,
    total: reports.length,
    passed: count('ok'),
    missing: count('missing'),
    invalid: count('invalid'),
    mismatch: count('mismatch'),
  };
}
