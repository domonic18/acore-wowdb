import { pathToFileURL } from 'node:url';

import { closeDb } from '../db/kysely.js';
import { AppError } from '../errors/app-error.js';

export interface CliIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
}

export function writeJson(io: CliIo, payload: unknown): void {
  io.stdout(`${JSON.stringify(payload, null, 2)}\n`);
}

export function classifyError(error: unknown): string {
  if (error instanceof AppError) return `${error.code}: ${error.message}`;
  if (error instanceof Error) return error.message;
  return String(error);
}

/** 两空格分隔的等宽文本表：表头下划线分隔，列宽取表头与各行单元格的最大值 */
export function printTable(
  headers: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...rows.map((row) => (row[index] ?? '').length)),
  );
  const pad = (value: string, width: number) => value.padEnd(width, ' ');
  return [
    headers.map((header, index) => pad(header, widths[index] ?? header.length)).join('  '),
    widths.map((width) => '-'.repeat(width)).join('  '),
    ...rows.map((row) =>
      row.map((cell, index) => pad(cell, widths[index] ?? cell.length)).join('  '),
    ),
  ].join('\n');
}

export const processIo: CliIo = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
};

/**
 * 脚本入口守卫：仅当本模块就是 `node` 直接执行的入口时才运行（被 vitest / 其它模块 import 时不触发），
 * 异常落 stderr 并以 1 退出，结束后关闭连接池。
 */
export async function runCliEntry(entryModuleUrl: string, run: () => Promise<void>): Promise<void> {
  const entryPath = process.argv[1];
  if (entryPath === undefined || entryModuleUrl !== pathToFileURL(entryPath).href) return;
  try {
    await run();
  } catch (error) {
    process.stderr.write(`错误：${classifyError(error)}\n`);
    process.exitCode = 1;
  } finally {
    await closeDb().catch(() => undefined);
  }
}
