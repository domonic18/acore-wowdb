import { PassThrough } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { createFfmpegPngTranscoder, type SpawnTranscoderFn } from './png-transcoder.js';

interface FakeBehavior {
  readonly code?: number | null;
  readonly stdout?: Buffer;
  readonly stderr?: string;
  readonly error?: Error;
}

interface SpawnRecord {
  readonly command: string;
  readonly args: readonly string[];
  readonly input: Buffer[];
}

function fakeSpawn(behavior: FakeBehavior): {
  spawnFn: SpawnTranscoderFn;
  records: SpawnRecord[];
} {
  const records: SpawnRecord[] = [];
  const spawnFn: SpawnTranscoderFn = (command, args) => {
    const record: SpawnRecord = { command, args: [...args], input: [] };
    records.push(record);
    const stdin = new PassThrough();
    stdin.on('data', (chunk: Buffer) => record.input.push(Buffer.from(chunk)));
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    let errorListener: ((error: Error) => void) | null = null;
    let closeListener: ((code: number | null) => void) | null = null;
    setImmediate(() => {
      if (behavior.error) {
        errorListener?.(behavior.error);
        return;
      }
      if (behavior.stderr) stderr.write(behavior.stderr);
      if (behavior.stdout) stdout.write(behavior.stdout);
      stdout.end();
      stderr.end();
      closeListener?.(behavior.code === undefined ? 0 : behavior.code);
    });
    return {
      stdin,
      stdout,
      stderr,
      onError(listener) {
        errorListener = listener;
      },
      onClose(listener) {
        closeListener = listener;
      },
    };
  };
  return { spawnFn, records };
}

const TWO_PIXEL_IMAGE = {
  width: 2,
  height: 1,
  rgba: new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255]),
};

describe('createFfmpegPngTranscoder', () => {
  it('当 ffmpeg 成功时应把 RGBA 像素经 stdin 传入并返回 stdout 的 PNG 字节', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const { spawnFn, records } = fakeSpawn({ stdout: png });
    const transcoder = createFfmpegPngTranscoder('/usr/bin/ffmpeg', spawnFn);

    const output = await transcoder.toPng(TWO_PIXEL_IMAGE, '1024x768.png');

    expect(output).toEqual(png);
    expect(records).toHaveLength(1);
    expect(records[0]!.command).toBe('/usr/bin/ffmpeg');
    expect(records[0]!.args).toEqual([
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      '2x1',
      '-i',
      'pipe:0',
      '-frames:v',
      '1',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      'pipe:1',
    ]);
    expect(Buffer.concat(records[0]!.input)).toEqual(Buffer.from(TWO_PIXEL_IMAGE.rgba));
  });

  it('当输入字节数与宽高不符时应直接拒绝而不启动 ffmpeg', async () => {
    const { spawnFn, records } = fakeSpawn({ stdout: Buffer.from('x') });
    const transcoder = createFfmpegPngTranscoder('ffmpeg', spawnFn);

    await expect(
      transcoder.toPng({ width: 2, height: 1, rgba: new Uint8Array(4) }, 'bad.png'),
    ).rejects.toThrow('PNG 转码输入尺寸不符（bad.png）');
    expect(records).toHaveLength(0);
  });

  it('当 ffmpeg 退出码非 0 时应拒绝并附带标签与 stderr 摘要', async () => {
    const { spawnFn } = fakeSpawn({ code: 1, stderr: 'Invalid data found when processing input' });
    const transcoder = createFfmpegPngTranscoder('ffmpeg', spawnFn);

    await expect(transcoder.toPng(TWO_PIXEL_IMAGE, 'maps/1.png')).rejects.toThrow(
      /ffmpeg 转码失败（maps\/1\.png）退出码 1：Invalid data found/,
    );
  });

  it('当 ffmpeg 未产出字节时应拒绝', async () => {
    const { spawnFn } = fakeSpawn({ stdout: Buffer.alloc(0) });
    const transcoder = createFfmpegPngTranscoder('ffmpeg', spawnFn);

    await expect(transcoder.toPng(TWO_PIXEL_IMAGE, 'empty.png')).rejects.toThrow(
      'ffmpeg 转码结果为空',
    );
  });

  it('当 ffmpeg 无法启动时应拒绝', async () => {
    const { spawnFn } = fakeSpawn({ error: new Error('spawn ffmpeg ENOENT') });
    const transcoder = createFfmpegPngTranscoder('ffmpeg', spawnFn);

    await expect(transcoder.toPng(TWO_PIXEL_IMAGE, 'a.png')).rejects.toThrow(
      'ffmpeg 启动失败（ffmpeg）',
    );
  });
});
