import { AwsClient } from 'aws4fetch';

import type { Uploader } from './cos-uploader.js';

export interface S3UploaderOptions {
  readonly endpoint: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly bucket: string;
  readonly region: string;
  readonly timeoutMs?: number;
  readonly retries?: number;
}

export class S3RequestError extends Error {
  constructor(
    readonly action: string,
    readonly key: string,
    readonly status: number,
    readonly code: string | null,
  ) {
    super(`S3 ${action} ${key} → HTTP ${status}${code ? ` ${code}` : ''}`);
    this.name = 'S3RequestError';
  }
}

/** 路径式寻址兼容 R2 / MinIO；对象键按段编码并保留路径分隔符。 */
export function s3ObjectUrl(
  options: Pick<S3UploaderOptions, 'endpoint' | 'bucket'>,
  key: string,
): string {
  const endpoint = options.endpoint.replace(/\/+$/, '');
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  return `${endpoint}/${options.bucket}/${encodedKey}`;
}

async function throwRequestError(response: Response, action: string, key: string): Promise<never> {
  let code: string | null = null;
  try {
    code = (await response.text()).match(/<Code>([^<]+)<\/Code>/)?.[1] ?? null;
  } catch {
    // 错误体不可读时保留 HTTP 状态，不让解析错误覆盖真实失败。
  }
  throw new S3RequestError(action, key, response.status, code);
}

/** Buffer 请求可重放，aws4fetch 的有限重试不会重放已消费的流。 */
export function createS3Uploader(options: S3UploaderOptions): Uploader {
  const client = new AwsClient({
    accessKeyId: options.accessKeyId,
    secretAccessKey: options.secretAccessKey,
    service: 's3',
    region: options.region,
    retries: options.retries ?? 2,
  });
  const timeoutMs = options.timeoutMs ?? 30_000;

  return {
    async put(key, body, metadata) {
      const init: RequestInit & { duplex: 'half' } = {
        method: 'PUT',
        body: new Uint8Array(body),
        headers: {
          'content-type': metadata.contentType,
          'cache-control': metadata.cacheControl,
        },
        signal: AbortSignal.timeout(timeoutMs),
        duplex: 'half',
      };
      const response = await client.fetch(s3ObjectUrl(options, key), init);
      if (!response.ok) await throwRequestError(response, 'putObject', key);
    },

    async get(key) {
      const response = await client.fetch(s3ObjectUrl(options, key), {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 404) return null;
      if (!response.ok) await throwRequestError(response, 'getObject', key);
      return Buffer.from(await response.arrayBuffer());
    },
  };
}
