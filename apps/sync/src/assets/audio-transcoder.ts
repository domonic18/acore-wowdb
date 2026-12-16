import { spawn } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';

/**
 * 音频转码：ffmpeg 从 stdin 读原始 wav / mp3，输出 Ogg Opus 到 stdout（不经临时文件）。
 */

export interface AudioTranscoder {
  toOgg(input: Buffer, path: string): Promise<Buffer>;
}

export interface TranscoderProcess {
  readonly stdin: Writable;
  readonly stdout: Readable;
  readonly stderr: Readable;
  onError(listener: (error: Error) => void): void;
  onClose(listener: (code: number | null) => void): void;
}

export type SpawnTranscoderFn = (command: string, args: readonly string[]) => TranscoderProcess;

// 不用 libvorbis：Homebrew 的 ffmpeg（staging runner 同款）未编译该编码器，原生 vorbis 又只支持双声道；
// libopus 是各平台 ffmpeg 的标准配置，Ogg 容器仍是 audio/ogg
const FFMPEG_ARGS = [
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
] as const;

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

export function createFfmpegTranscoder(
  ffmpegPath: string,
  spawnFn: SpawnTranscoderFn = defaultSpawn,
): AudioTranscoder {
  return {
    toOgg(input, path) {
      return new Promise<Buffer>((resolve, reject) => {
        let settled = false;
        const fail = (error: Error): void => {
          if (settled) return;
          settled = true;
          reject(error);
        };
        const child = spawnFn(ffmpegPath, FFMPEG_ARGS);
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
            fail(new Error(`ffmpeg 转码失败（${path}）退出码 ${code ?? 'null'}：${detail}`));
            return;
          }
          const output = Buffer.concat(chunks);
          if (output.length === 0) {
            fail(new Error(`ffmpeg 转码结果为空（${path}）`));
            return;
          }
          settled = true;
          resolve(output);
        });
        // ffmpeg 提前退出时 stdin 写入会 EPIPE，错误以 close 退出码为准
        child.stdin.on('error', () => undefined);
        child.stdin.end(input);
      });
    },
  };
}
