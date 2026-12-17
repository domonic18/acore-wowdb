import { modelFileKey } from '../parsers/model.js';
import { MpqArchive } from './mpq.js';
import { listSoundArchives } from './sound-extractor.js';

/**
 * 模型字节源：复用声音管线的 MPQ 归档加载顺序（last-wins），文件键来自各归档 (listfile) 的并集。
 */
export interface ModelFileSource {
  /** 小写斜杠路径键（含扩展名，如 item/objectcomponents/.../foo.m2） */
  readonly fileKeys: ReadonlySet<string>;
  /** 读取原始字节（key 含扩展名）；归档中不存在或编码不支持返回 null */
  readFile(key: string): Promise<Buffer | null>;
  close(): Promise<void>;
}

export async function openMpqModelSource(mpqDir: string): Promise<ModelFileSource> {
  const paths = await listSoundArchives(mpqDir);
  if (paths.length === 0) throw new Error(`MPQ 目录中没有可用的归档：${mpqDir}`);
  const archives: MpqArchive[] = [];
  try {
    for (const path of paths) archives.push(await MpqArchive.open(path));
  } catch (error) {
    await Promise.all(archives.map((archive) => archive.close().catch(() => undefined)));
    throw error;
  }
  // last-wins：后加载的归档优先
  const ordered = [...archives].reverse();
  const fileKeys = new Set<string>();
  for (const archive of ordered) {
    const listfile = await archive.readFile('(listfile)');
    if (!listfile) continue;
    for (const line of listfile.toString('latin1').split(/\r?\n/)) {
      const key = modelFileKey(line);
      if (key !== '') fileKeys.add(key);
    }
  }
  return {
    fileKeys,
    async readFile(key: string) {
      for (const archive of ordered) {
        const data = await archive.readFile(key);
        if (data) return data;
      }
      return null;
    },
    async close() {
      await Promise.all(archives.map((archive) => archive.close().catch(() => undefined)));
    },
  };
}
