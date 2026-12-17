import { spawn } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';

/**
 * PNG 转码：ffmpeg 从 stdin 读原始 RGBA 像素，输出 PNG 到 stdout（不经临时文件）。
 * Homebrew ffmpeg（staging runner 同款）未编译 libwebp 编码器，地图贴图统一输出 PNG。
 */

export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

export interface PngTranscoder {
  toPng(image: RgbaImage, label: string): Promise<Buffer>;
}

export interface TranscoderProcess {
  readonly stdin: Writable;
  readonly stdout: Readable;
  readonly stderr: Readable;
  onError(listener: (error: Error) => void): void;
  onClose(listener: (code: number | null) => void): void;
}

export type SpawnTranscoderFn = (command: string, args: readonly string[]) => TranscoderProcess;

function ffmpegArgs(width: number, height: number): readonly string[] {
  return [
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    `${width}x${height}`,
    '-i',
    'pipe:0',
    '-frames:v',
    '1',
    '-f',
    'image2pipe',
    '-vcodec',
    'png',
    'pipe:1',
  ];
}

const STDERR_SAMPLE_LIMIT = 500;

function defaultSpawn(command: string, args: readonly string[]): TranscoderProcess {
  const child = spawn(command, [...args], { stdio: ['pipe', 'pipe', 'pipe'] });
  return {
    stdin: child.stdin,
    stdout: child.stdout,
    stderr: child.stderr,
    onError(listener) {
      child.on('error', listener);
    },
    onClose(listener) {
      child.on('close', (code) => listener(code));
    },
  };
}

export function createFfmpegPngTranscoder(
  ffmpegPath: string,
  spawnFn: SpawnTranscoderFn = defaultSpawn,
): PngTranscoder {
  return {
    toPng(image, label) {
      return new Promise<Buffer>((resolve, reject) => {
        if (image.rgba.length !== image.width * image.height * 4) {
          reject(
            new Error(
              `PNG 转码输入尺寸不符（${label}）：期望 ${image.width * image.height * 4} 字节，实际 ${image.rgba.length}`,
            ),
          );
          return;
        }
        let settled = false;
        const fail = (error: Error): void => {
          if (settled) return;
          settled = true;
          reject(error);
        };
        const child = spawnFn(ffmpegPath, ffmpegArgs(image.width, image.height));
        const chunks: Buffer[] = [];
        const stderrChunks: Buffer[] = [];
        child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
        child.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk));
        child.onError((error) => {
          fail(new Error(`ffmpeg 启动失败（${ffmpegPath}）：${error.message}`, { cause: error }));
        });
        child.onClose((code) => {
          if (settled) return;
          if (code !== 0) {
            const detail = Buffer.concat(stderrChunks)
              .toString('utf8')
              .trim()
              .slice(0, STDERR_SAMPLE_LIMIT);
            fail(new Error(`ffmpeg 转码失败（${label}）退出码 ${code ?? 'null'}：${detail}`));
            return;
          }
          const output = Buffer.concat(chunks);
          if (output.length === 0) {
            fail(new Error(`ffmpeg 转码结果为空（${label}）`));
            return;
          }
          settled = true;
          resolve(output);
        });
        // ffmpeg 提前退出时 stdin 写入会 EPIPE，错误以 close 退出码为准
        child.stdin.on('error', () => undefined);
        child.stdin.end(
          Buffer.from(image.rgba.buffer, image.rgba.byteOffset, image.rgba.byteLength),
        );
      });
    },
  };
}
