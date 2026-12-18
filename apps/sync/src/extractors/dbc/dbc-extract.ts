import { access, mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { listMpqArchives } from '../../assets/mpq-archives.js';
import { MpqArchive } from '../../assets/mpq.js';
import { DBC_LAYOUTS, type DbcLayout } from './layouts.js';

export type DbcExtractStatus = 'extracted' | 'skipped' | 'missing' | 'unsupported';

export interface DbcExtractEntry {
  readonly name: string;
  readonly status: DbcExtractStatus;
  readonly detail: string;
}

export interface DbcExtractOptions {
  /** 3.3.5a 客户端 Data 目录（含 common.MPQ / patch*.MPQ / zhCN\ 等） */
  readonly mpqDir: string;
  readonly outDir: string;
  readonly layouts?: readonly DbcLayout[];
  /** 已存在的输出文件默认跳过；true 时重写 */
  readonly overwrite?: boolean;
  readonly log?: (message: string) => void;
}

export interface DbcExtractResult {
  readonly outDir: string;
  /** 参与的归档（按加载顺序） */
  readonly archives: readonly string[];
  /** 各归档 (listfile) 均不可读时为 false，此时 unsupported 会退化为 missing */
  readonly listfileAvailable: boolean;
  readonly entries: readonly DbcExtractEntry[];
  readonly extracted: number;
  readonly skipped: number;
  readonly missing: number;
  readonly unsupported: number;
}

const DBC_CLIENT_DIR = 'DBFilesClient';
const LISTFILE_PREFIX = `${DBC_CLIENT_DIR.toLowerCase()}/`;

function clientKey(layout: DbcLayout): string {
  return `${DBC_CLIENT_DIR}\\${layout.name}.dbc`;
}

/** 归档 listfile 路径大小写与分隔符不固定，统一成小写 `/` 形式再比对 */
function normalizeListfileLine(line: string): string {
  return line.trim().toLowerCase().replaceAll('\\', '/');
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * 从 3.3.5a 客户端 MPQ 归档提取同步器实际读取的 DBC 到目录（last-wins：后加载的归档优先）。
 * 输出先写 `.tmp` 再 rename，中断不会留下半截文件被下次当作已存在跳过。
 * 读不到时按归档 (listfile) 区分：列出了但读不出 → unsupported（加密 / 不支持的压缩，需 MPQ 编辑器手动提取），
 * 未列出 → missing。
 */
export async function extractDbcFromClient(options: DbcExtractOptions): Promise<DbcExtractResult> {
  const layouts = options.layouts ?? DBC_LAYOUTS;
  const log = options.log ?? (() => undefined);
  const paths = await listMpqArchives(options.mpqDir);
  if (paths.length === 0) throw new Error(`MPQ 目录中没有可用的归档：${options.mpqDir}`);
  const archives: MpqArchive[] = [];
  try {
    for (const path of paths) archives.push(await MpqArchive.open(path));
  } catch (error) {
    await Promise.all(archives.map((archive) => archive.close().catch(() => undefined)));
    throw error;
  }

  try {
    const ordered = [...archives].reverse();
    const listed = new Set<string>();
    let listfileAvailable = false;
    for (const archive of ordered) {
      const listfile = await archive.readFile('(listfile)');
      if (!listfile) continue;
      listfileAvailable = true;
      for (const line of listfile.toString('latin1').split(/\r?\n/)) {
        const key = normalizeListfileLine(line);
        if (key.startsWith(LISTFILE_PREFIX)) listed.add(key);
      }
    }

    await mkdir(options.outDir, { recursive: true });
    const entries: DbcExtractEntry[] = [];
    for (const layout of layouts) {
      const outPath = join(options.outDir, `${layout.name}.dbc`);
      if (!options.overwrite && (await exists(outPath))) {
        log(`[dbc-extract] 跳过 ${layout.name}（已存在，--overwrite 才重写）`);
        entries.push({ name: layout.name, status: 'skipped', detail: '输出文件已存在' });
        continue;
      }
      let data: Buffer | null = null;
      for (const archive of ordered) {
        data = await archive.readFile(clientKey(layout));
        if (data) break;
      }
      if (!data) {
        if (listed.has(`${LISTFILE_PREFIX}${layout.name}.dbc`.toLowerCase())) {
          log(`[dbc-extract] 不支持 ${layout.name}（归档中有此文件但读不出：加密 / 不支持的压缩）`);
          entries.push({
            name: layout.name,
            status: 'unsupported',
            detail: '归档中有此文件但读不出（加密 / 不支持的压缩），请用 MPQ 编辑器手动提取',
          });
        } else {
          log(`[dbc-extract] 缺失 ${layout.name}（归档 listfile 中没有）`);
          entries.push({ name: layout.name, status: 'missing', detail: '归档中没有此文件' });
        }
        continue;
      }
      const tmpPath = `${outPath}.tmp`;
      await writeFile(tmpPath, data);
      await rename(tmpPath, outPath);
      log(`[dbc-extract] 提取 ${layout.name}（${data.length} 字节）`);
      entries.push({ name: layout.name, status: 'extracted', detail: `${data.length} 字节` });
    }

    const count = (status: DbcExtractStatus): number =>
      entries.filter((entry) => entry.status === status).length;
    return {
      outDir: options.outDir,
      archives: paths,
      listfileAvailable,
      entries,
      extracted: count('extracted'),
      skipped: count('skipped'),
      missing: count('missing'),
      unsupported: count('unsupported'),
    };
  } finally {
    await Promise.all(archives.map((archive) => archive.close().catch(() => undefined)));
  }
}
