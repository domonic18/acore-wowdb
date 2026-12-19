import COS from 'cos-nodejs-sdk-v5';

/**
 * COS 对象读写的最小封装。cos-nodejs-sdk-v5 是 CJS 回调风格（类型声明里的 Promise 重载运行时并不存在），
 * 这里统一转成 Promise；接口 Uploader 供管线与测试替身使用。
 */

export interface Uploader {
  put(key: string, body: Buffer, metadata: ObjectMetadata): Promise<void>;
  /** 对象不存在（404 / NoSuchKey）→ null，其余错误抛出 */
  get(key: string): Promise<Buffer | null>;
}

export interface ObjectMetadata {
  readonly contentType: string;
  readonly cacheControl: string;
}

export interface UploaderOptions {
  readonly secretId: string;
  readonly secretKey: string;
  readonly bucket: string;
  readonly region: string;
  readonly timeoutMs?: number;
}

/** SDK 回调的错误形态（只取用得到的字段，避免依赖 SDK 的联合类型） */
interface SdkFailure {
  readonly code?: string;
  readonly statusCode?: number;
  readonly message?: string;
}

type SdkCallback<T> = (err: SdkFailure | null, data: T) => void;

function invoke<T>(call: (callback: SdkCallback<T>) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    call((err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
  });
}

function describeFailure(action: string, key: string, err: SdkFailure): Error {
  return new Error(
    `COS ${action} ${key} → ${err.code ?? '?'} HTTP ${err.statusCode ?? '-'}: ${err.message ?? ''}`,
    {
      cause: err,
    },
  );
}

function isObjectNotFound(err: SdkFailure): boolean {
  return err.statusCode === 404 || err.code === 'NoSuchKey';
}

export function createUploader(options: UploaderOptions): Uploader {
  const cos = new COS({
    SecretId: options.secretId,
    SecretKey: options.secretKey,
    Protocol: 'https:',
    Timeout: options.timeoutMs,
    KeepAlive: true,
  });
  const scope = { Bucket: options.bucket, Region: options.region };

  return {
    async put(key, body, metadata) {
      await invoke<COS.PutObjectResult>((callback) =>
        cos.putObject(
          {
            ...scope,
            Key: key,
            Body: body,
            ContentLength: body.length,
            ContentType: metadata.contentType,
            CacheControl: metadata.cacheControl,
          },
          callback,
        ),
      ).catch((err: unknown) => {
        throw describeFailure('putObject', key, err as SdkFailure);
      });
    },

    async get(key) {
      try {
        const data = await invoke<COS.GetObjectResult>((callback) =>
          cos.getObject({ ...scope, Key: key }, callback),
        );
        return data.Body;
      } catch (err) {
        if (isObjectNotFound(err as SdkFailure)) return null;
        throw describeFailure('getObject', key, err as SdkFailure);
      }
    },
  };
}
