import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

import type { Uploader } from './cos-uploader.js';

let tmpSequence = 0;

/**
 * 本地目录落盘（`ASSETS_SINK=local`）：对象键即 root 下的相对路径，供任意静态服务器托管；
 * Content-Type / Cache-Control 由托管方决定、不落盘。写入先 `.tmp` 再 rename，并发同键写互不覆盖半截文件。
 */
export function createLocalUploader(rootDir: string): Uploader {
  const root = resolve(rootDir);

  function targetOf(key: string): string {
    const target = resolve(root, key);
    if (target !== root && !target.startsWith(root + sep)) {
      throw new Error(`对象键越出落盘目录：${JSON.stringify(key)}`);
    }
    return target;
  }

  return {
    async put(key, body) {
      const target = targetOf(key);
      await mkdir(dirname(target), { recursive: true });
      const tmp = `${target}.${process.pid}-${tmpSequence++}.tmp`;
      await writeFile(tmp, body);
      await rename(tmp, target);
    },

    async get(key) {
      try {
        return await readFile(targetOf(key));
      } catch (error) {
        if ((error as { code?: string }).code === 'ENOENT') return null;
        throw error;
      }
    },
  };
}
