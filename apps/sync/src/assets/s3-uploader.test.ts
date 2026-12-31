import { afterEach, describe, expect, it, vi } from 'vitest';

import { createS3Uploader, S3RequestError, s3ObjectUrl } from './s3-uploader.js';

const OPTIONS = {
  endpoint: 'https://objects.example.com',
  accessKeyId: 'test-access-key',
  secretAccessKey: 'test-secret-key',
  bucket: 'asset-bucket',
  region: 'auto',
  retries: 0,
} as const;

interface FetchCall {
  readonly request: Request;
  readonly url: URL;
}

function mockFetch(respond: (request: Request) => Response): FetchCall[] {
  const calls: FetchCall[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request | URL | string, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(String(input), init);
      calls.push({ request, url: new URL(request.url) });
      return respond(request);
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('S3 资产上传器', () => {
  it('上传时应签名并保留内容类型、缓存头与请求体', async () => {
    const calls = mockFetch(() => new Response(null, { status: 200 }));
    const uploader = createS3Uploader(OPTIONS);

    await uploader.put('wowdb/icons/a b.webp', Buffer.from('webp-bytes'), {
      contentType: 'image/webp',
      cacheControl: 'public, max-age=31536000, immutable',
    });

    expect(calls).toHaveLength(1);
    const { request, url } = calls[0]!;
    expect(request.method).toBe('PUT');
    expect(url.toString()).toBe('https://objects.example.com/asset-bucket/wowdb/icons/a%20b.webp');
    expect(request.headers.get('authorization')).toContain('AWS4-HMAC-SHA256');
    expect(request.headers.get('authorization')).toContain('/auto/s3/aws4_request');
    expect(request.headers.get('x-amz-content-sha256')).toBe('UNSIGNED-PAYLOAD');
    expect(request.headers.get('content-type')).toBe('image/webp');
    expect(request.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect((request as Request & { duplex?: string }).duplex).toBe('half');
    expect(Buffer.from(await request.clone().arrayBuffer()).toString()).toBe('webp-bytes');
  });

  it('读取时应区分成功、对象不存在与权限错误', async () => {
    mockFetch((request) => {
      if (request.url.endsWith('/missing')) return new Response(null, { status: 404 });
      if (request.url.endsWith('/denied')) {
        return new Response('<Error><Code>AccessDenied</Code></Error>', { status: 403 });
      }
      return new Response('object-bytes', { status: 200 });
    });
    const uploader = createS3Uploader(OPTIONS);

    expect((await uploader.get('wowdb/found'))?.toString()).toBe('object-bytes');
    expect(await uploader.get('wowdb/missing')).toBeNull();
    const error = await uploader.get('wowdb/denied').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(S3RequestError);
    expect(error).toMatchObject({ status: 403, code: 'AccessDenied', action: 'getObject' });
  });

  it('上传失败时应保留 HTTP 状态和 S3 错误码', async () => {
    mockFetch(() => new Response('<Error><Code>InternalError</Code></Error>', { status: 500 }));
    const uploader = createS3Uploader(OPTIONS);

    await expect(
      uploader.put('wowdb/icons/broken.webp', Buffer.from('x'), {
        contentType: 'image/webp',
        cacheControl: 'no-cache',
      }),
    ).rejects.toMatchObject({ status: 500, code: 'InternalError', action: 'putObject' });
  });

  it('对象地址应去除端点尾斜杠并按段编码', () => {
    expect(
      s3ObjectUrl(
        { ...OPTIONS, endpoint: 'https://objects.example.com/' },
        'wowdb/models/a&b c.m2',
      ),
    ).toBe('https://objects.example.com/asset-bucket/wowdb/models/a%26b%20c.m2');
  });
});
