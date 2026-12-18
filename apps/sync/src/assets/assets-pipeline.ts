import type { Logger } from 'pino';

import { UnauthorizedError } from './acore-res-client.js';
import { IMMUTABLE_CACHE_CONTROL } from './constants.js';
import type { Uploader } from './cos-uploader.js';
import type { IconSource } from './icon-source.js';
import { iconManifestCodec } from './manifest.js';
import { runIncrementalUpload, uploadSummary } from './upload-runner.js';

/** 图标内容不变（BLP 转 webp 由源端决定），允许浏览器与 CDN 长缓存；--force 重传后需 PurgeUrlsCache */
export const ICON_CONTENT_TYPE = 'image/webp';

const DEFAULT_CONCURRENCY = 8;
/** 每完成 N 个对象写回一次 manifest：进程被杀最多重传 N 个，不至于每 8 个写一次 */
const DEFAULT_FLUSH_EVERY = 500;

export interface RunAssetsUploadOptions {
  readonly source: IconSource;
  readonly uploader: Uploader;
  /** 对象键前缀，如 wowdb → wowdb/icons/<name>.webp + wowdb/assets-manifest.json */
  readonly keyPrefix: string;
  readonly concurrency?: number;
  readonly force?: boolean;
  readonly limit?: number | undefined;
  readonly manifestFlushEvery?: number;
  readonly log: Logger;
}

export interface AssetsUploadSummary {
  /** 源端清单总数 */
  readonly listed: number;
  /** 本轮计划上传数 */
  readonly planned: number;
  readonly uploaded: number;
  /** 已在 manifest（icons / missing）而未计划的数量 */
  readonly skipped: number;
  /** 本轮源端 404 / 422 的数量 */
  readonly missing: number;
  /** 网络错误 / 5xx / COS 失败的数量，> 0 时 CLI 退出码 1；成功项已持久化，重跑只补这些 */
  readonly failed: number;
  readonly failedSamples: readonly string[];
  readonly bytes: number;
  readonly durationMs: number;
}

export function iconObjectKey(prefix: string, name: string): string {
  return `${prefix}/icons/${name}.webp`;
}

export function manifestObjectKey(prefix: string): string {
  return `${prefix}/assets-manifest.json`;
}

export async function runAssetsUpload(
  options: RunAssetsUploadOptions,
): Promise<AssetsUploadSummary> {
  const { source, uploader, log, keyPrefix } = options;

  // 并发 401 只重登一次；登录失败原样抛出（整轮无法继续）
  let relogin: Promise<string> | null = null;
  const reloginOnce = (): Promise<string> => {
    relogin ??= source.login().finally(() => {
      relogin = null;
    });
    return relogin;
  };
  const withRelogin = async <T>(operation: () => Promise<T>): Promise<T> => {
    try {
      return await operation();
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) throw err;
      log.warn({ err }, '图标源拒绝令牌，重新登录后重试一次');
      await reloginOnce();
      return operation();
    }
  };

  await source.login();
  const names = await withRelogin(() => source.listIcons());

  const outcome = await runIncrementalUpload({
    uploader,
    codec: iconManifestCodec,
    manifestKey: manifestObjectKey(keyPrefix),
    items: names,
    keysOf: (name) => [name],
    concurrency: options.concurrency ?? DEFAULT_CONCURRENCY,
    flushEvery: options.manifestFlushEvery ?? DEFAULT_FLUSH_EVERY,
    force: options.force ?? false,
    limit: options.limit,
    log,
    messages: {
      plan: '图标上传计划已生成',
      progress: '图标上传进度（manifest 已写回）',
      flushWarn: 'manifest 中途写回失败，稍后重试',
      fail: '图标上传失败',
    },
    failLabel: (name) => name,
    failFields: (name) => ({ name }),
    process: async (name, report) => {
      const body = await withRelogin(() => source.fetchIcon(name));
      if (body === 'missing') {
        report.missingKey(name);
        return 'missing';
      }
      await uploader.put(iconObjectKey(keyPrefix, name), body, {
        contentType: ICON_CONTENT_TYPE,
        cacheControl: IMMUTABLE_CACHE_CONTROL,
      });
      report.uploadedKey(name, body.length);
      return 'uploaded';
    },
  });
  return uploadSummary(outcome);
}
