import { PassThrough } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { createFfmpegTranscoder, type SpawnTranscoderFn } from './audio-transcoder.js';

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

describe('createFfmpegTranscoder', () => {
  it('当 ffmpeg 成功时应把输入经 stdin 传入并返回 stdout 的 OGG 字节', async () => {
    const ogg = Buffer.from([0x4f, 0x67, 0x67, 0x53]);
    const { spawnFn, records } = fakeSpawn({ stdout: ogg });
    const transcoder = createFfmpegTranscoder('/usr/bin/ffmpeg', spawnFn);
    const input = Buffer.from('RIFF-raw-wav');

    const output = await transcoder.toOgg(input, 'Sound\\Test\\a.wav');

    expect(output).toEqual(ogg);
    expect(records).toHaveLength(1);
    expect(records[0]!.command).toBe('/usr/bin/ffmpeg');
    expect(records[0]!.args).toEqual([
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      'pipe:0',
      '-vn',
      '-c:a',
      'libopus',
      '-b:a',
      '96k',
      '-f',
      'ogg',
      'pipe:1',
    ]);
    expect(Buffer.concat(records[0]!.input)).toEqual(input);
  });

  it('当 ffmpeg 退出码非 0 时应拒绝并附带路径与 stderr 摘要', async () => {
    const { spawnFn } = fakeSpawn({ code: 1, stderr: 'Invalid data found when processing input' });
    const transcoder = createFfmpegTranscoder('ffmpeg', spawnFn);

    await expect(transcoder.toOgg(Buffer.from('x'), 'Sound\\Bad.wav')).rejects.toThrow(
      /ffmpeg 转码失败（Sound\\Bad\.wav）退出码 1：Invalid data found/,
    );
  });

  it('当 ffmpeg 未产出字节时应拒绝', async () => {
    const { spawnFn } = fakeSpawn({ stdout: Buffer.alloc(0) });
    const transcoder = createFfmpegTranscoder('ffmpeg', spawnFn);

    await expect(transcoder.toOgg(Buffer.from('x'), 'Sound\\Empty.wav')).rejects.toThrow(
      'ffmpeg 转码结果为空',
    );
  });

  it('当 ffmpeg 无法启动时应拒绝', async () => {
    const { spawnFn } = fakeSpawn({ error: new Error('spawn ffmpeg ENOENT') });
    const transcoder = createFfmpegTranscoder('ffmpeg', spawnFn);

    await expect(transcoder.toOgg(Buffer.from('x'), 'Sound\\A.wav')).rejects.toThrow(
      'ffmpeg 启动失败（ffmpeg）',
    );
  });
});
