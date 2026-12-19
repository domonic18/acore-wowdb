import { openMpqSource } from '../extractors/mpq/mpq-source.js';
import { modelFileKey } from '../parsers/model.js';

/**
 * 模型字节源：复用资产管线的 MPQ 归档加载顺序（last-wins），文件键来自各归档 (listfile) 的并集。
 */
export interface ModelFileSource {
  /** 小写斜杠路径键（含扩展名，如 item/objectcomponents/.../foo.m2） */
  readonly fileKeys: ReadonlySet<string>;
  /** 读取原始字节（key 含扩展名）；归档中不存在或编码不支持返回 null */
  readFile(key: string): Promise<Buffer | null>;
  close(): Promise<void>;
}

export async function openMpqModelSource(mpqDir: string): Promise<ModelFileSource> {
  const source = await openMpqSource(mpqDir);
  const fileKeys = new Set<string>();
  await source.forEachListfileLine((line) => {
    const key = modelFileKey(line);
    if (key !== '') fileKeys.add(key);
  });
  return {
    fileKeys,
    readFile: (key) => source.readFile(key),
    close: () => source.close(),
  };
}
