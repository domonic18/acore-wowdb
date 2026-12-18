import type { Logger } from 'pino';

import { decodeBlp } from '@acore-wowdb/shared';

import { assertIconName, type IconSource } from './icon-source.js';
import { listMpqArchives } from './mpq-archives.js';
import { MpqArchive } from './mpq.js';
import type { WebpTranscoder } from './webp-transcoder.js';

/** listfile 行 → `Interface\Icons\<name>.blp`（大小写与分隔符不固定） */
const ICON_FILE_PATTERN = /^interface[\\/]icons[\\/]([^\\/]+)\.blp$/i;

export interface MpqIconSourceOptions {
  readonly mpqDir: string;
  readonly transcoder: WebpTranscoder;
  readonly log: Logger;
}

export type MpqIconSource = IconSource & { close(): Promise<void> };

/**
 * MPQ 图标源（`ICON_SOURCE=mpq`）：枚举各归档 (listfile) 里的 `Interface\Icons\*.blp`，
 * 图标名 = 文件名去扩展名小写（与 DBC 图标名归一口径一致，对象键 `<name>.webp` 与 acore-res 源相同）。
 * 字节按客户端加载顺序 last-wins 读取，BLP 经 shared 的唯一解码器 → RGBA → WebP。
 */
export async function openMpqIconSource(options: MpqIconSourceOptions): Promise<MpqIconSource> {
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
    // last-wins：后加载的归档优先
    const ordered = [...archives].reverse();
    let listfileAvailable = false;
    const clientPaths = new Map<string, string>();
    for (const archive of ordered) {
      const listfile = await archive.readFile('(listfile)');
      if (!listfile) continue;
      listfileAvailable = true;
      for (const line of listfile.toString('latin1').split(/\r?\n/)) {
        const clientPath = line.trim();
        const match = ICON_FILE_PATTERN.exec(clientPath);
        if (match?.[1]) clientPaths.set(match[1].toLowerCase(), clientPath);
      }
    }
    if (!listfileAvailable) {
      throw new Error('所有归档的 (listfile) 都不可读，无法枚举 Interface\\Icons 图标');
    }
    options.log.info({ icons: clientPaths.size, archives: paths.length }, 'MPQ 图标清单已枚举');

    return {
      // 无鉴权；接口约定 login 返回令牌，这里返回空串即可
      login: () => Promise.resolve(''),

      async listIcons() {
        return [...clientPaths.keys()].sort();
      },

      async fetchIcon(name) {
        assertIconName(name);
        const clientPath = clientPaths.get(name.toLowerCase());
        if (!clientPath) return 'missing';
        let data: Buffer | null = null;
        for (const archive of ordered) {
          data = await archive.readFile(clientPath);
          if (data) break;
        }
        if (!data) return 'missing';
        const decoded = decodeBlp(data);
        if (!decoded) {
          options.log.warn({ name }, '图标 BLP 解码失败，按 missing 处理');
          return 'missing';
        }
        return options.transcoder.toWebp(
          { width: decoded.width, height: decoded.height, rgba: decoded.rgba },
          name,
        );
      },

      async close() {
        await Promise.all(archives.map((archive) => archive.close().catch(() => undefined)));
      },
    };
  } catch (error) {
    await Promise.all(archives.map((archive) => archive.close().catch(() => undefined)));
    throw error;
  }
}
