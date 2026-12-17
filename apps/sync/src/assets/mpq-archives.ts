import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * 3.3.5a 客户端 MPQ 归档枚举：按加载顺序（rank 升序）列出 MPQ_DIR 下参与资源加载的归档。
 * 仅枚举根目录与 zhCN 子目录；alternate.MPQ / backup 等非加载归档忽略。
 */

const LOCALE_DIR = 'zhCN';

/** 客户端加载顺序的 rank（越大越后加载、覆盖前者）；null 表示不参与加载 */
export function archiveRank(relativePath: string): number | null {
  const lower = relativePath.toLowerCase();
  const fixed: Readonly<Record<string, number>> = {
    'common.mpq': 10,
    'common-2.mpq': 11,
    'zhcn/base-zhcn.mpq': 15,
    'expansion.mpq': 20,
    'expansion-2.mpq': 21,
    'lichking.mpq': 30,
    'lichking-2.mpq': 31,
    'zhcn/locale-zhcn.mpq': 35,
    'zhcn/speech-zhcn.mpq': 36,
    'zhcn/expansion-locale-zhcn.mpq': 37,
    'zhcn/expansion-speech-zhcn.mpq': 38,
    'zhcn/lichking-locale-zhcn.mpq': 39,
    'zhcn/lichking-speech-zhcn.mpq': 40,
    'patch.mpq': 60,
    'patch-2.mpq': 61,
    'patch-3.mpq': 62,
    'zhcn/patch-zhcn.mpq': 70,
  };
  const fixedRank = fixed[lower];
  if (fixedRank !== undefined) return fixedRank;
  const localePatch = /^zhcn\/patch-zhcn-(\d+)\.mpq$/.exec(lower);
  if (localePatch) return 70 + Number(localePatch[1]);
  return null;
}

/** 按加载顺序返回 MPQ_DIR 下参与资源加载的归档绝对路径 */
export async function listMpqArchives(mpqDir: string): Promise<string[]> {
  let rootEntries;
  try {
    rootEntries = await readdir(mpqDir, { withFileTypes: true });
  } catch (cause) {
    throw new Error(`MPQ 目录不可读：${mpqDir}`, { cause });
  }
  const candidates: { rank: number; path: string }[] = [];
  for (const entry of rootEntries) {
    if (!entry.isFile()) continue;
    const rank = archiveRank(entry.name);
    if (rank !== null) candidates.push({ rank, path: join(mpqDir, entry.name) });
  }
  const localeDir = join(mpqDir, LOCALE_DIR);
  const localeEntries = await readdir(localeDir, { withFileTypes: true }).catch(() => []);
  for (const entry of localeEntries) {
    if (!entry.isFile()) continue;
    const rank = archiveRank(`${LOCALE_DIR}/${entry.name}`);
    if (rank !== null) candidates.push({ rank, path: join(localeDir, entry.name) });
  }
  candidates.sort((a, b) => a.rank - b.rank);
  return candidates.map((candidate) => candidate.path);
}
