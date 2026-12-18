import { MpqArchive } from './mpq.js';
import { listMpqArchives } from './mpq-archives.js';

/**
 * 客户端 MPQ 归档的公共读取源：按加载顺序打开 MPQ_DIR 全部归档，读取一律 last-wins（后加载归档优先）。
 * DBC 提取、图标、地图贴图、3D 模型资产共用；归档句柄由调用方 close() 释放。
 */
export interface MpqSource {
  /** 参与的归档（按加载顺序） */
  readonly archives: readonly string[];
  /**
   * 逐行遍历各归档 (listfile)（last-wins 顺序，latin1 解码，未去空白；不可读的 listfile 跳过）。
   * 返回值 = 至少有一个归档的 (listfile) 可读。
   */
  forEachListfileLine(visit: (line: string) => void): Promise<boolean>;
  /** 读取归档内文件（路径大小写不敏感、`/` 与 `\` 等价）；不存在或编码不支持返回 null */
  readFile(name: string): Promise<Buffer | null>;
  close(): Promise<void>;
}

function closeArchives(archives: readonly MpqArchive[]): Promise<void> {
  return Promise.all(archives.map((archive) => archive.close().catch(() => undefined))).then(
    () => undefined,
  );
}

export async function openMpqSource(mpqDir: string): Promise<MpqSource> {
  const paths = await listMpqArchives(mpqDir);
  if (paths.length === 0) throw new Error(`MPQ 目录中没有可用的归档：${mpqDir}`);
  const archives: MpqArchive[] = [];
  try {
    for (const path of paths) archives.push(await MpqArchive.open(path));
  } catch (error) {
    await closeArchives(archives);
    throw error;
  }
  const ordered = [...archives].reverse();
  return {
    archives: paths,
    async forEachListfileLine(visit) {
      let available = false;
      for (const archive of ordered) {
        const listfile = await archive.readFile('(listfile)');
        if (!listfile) continue;
        available = true;
        for (const line of listfile.toString('latin1').split(/\r?\n/)) visit(line);
      }
      return available;
    },
    async readFile(name) {
      for (const archive of ordered) {
        const data = await archive.readFile(name);
        if (data) return data;
      }
      return null;
    },
    close: () => closeArchives(archives),
  };
}
