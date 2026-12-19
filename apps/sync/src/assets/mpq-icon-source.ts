import type { Logger } from 'pino';

import { decodeBlp } from '@acore-wowdb/shared';

import { openMpqSource } from '../extractors/mpq/mpq-source.js';
import { assertIconName, type IconSource } from './icon-source.js';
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
  const source = await openMpqSource(options.mpqDir);
  try {
    const clientPaths = new Map<string, string>();
    const listfileAvailable = await source.forEachListfileLine((line) => {
      const clientPath = line.trim();
      const match = ICON_FILE_PATTERN.exec(clientPath);
      if (match?.[1]) clientPaths.set(match[1].toLowerCase(), clientPath);
    });
    if (!listfileAvailable) {
      throw new Error('所有归档的 (listfile) 都不可读，无法枚举 Interface\\Icons 图标');
    }
    options.log.info(
      { icons: clientPaths.size, archives: source.archives.length },
      'MPQ 图标清单已枚举',
    );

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
        const data = await source.readFile(clientPath);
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

      close: () => source.close(),
    };
  } catch (error) {
    await source.close();
    throw error;
  }
}
