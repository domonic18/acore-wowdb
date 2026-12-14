export const BATCH_MAX_KEYS = 50;
export const BATCH_MAX_URL_LENGTH = 2048;

/**
 * 按单批条数与 URL 长度双上限分片。
 * urlPrefix 为不含 keys 参数的完整前缀（如 https://db.example.com/api/v1/tooltip/batch?keys=）。
 */
export function chunkKeys(
  keys: readonly string[],
  urlPrefix: string,
  maxKeys = BATCH_MAX_KEYS,
  maxUrlLength = BATCH_MAX_URL_LENGTH,
): string[][] {
  const chunks: string[][] = [];
  let current: string[] = [];
  let length = urlPrefix.length;

  for (const key of keys) {
    const separator = current.length > 0 ? 1 : 0;
    const overflow = current.length >= maxKeys || length + separator + key.length > maxUrlLength;
    if (current.length > 0 && overflow) {
      chunks.push(current);
      current = [];
      length = urlPrefix.length;
    }
    current.push(key);
    length += (current.length > 1 ? 1 : 0) + key.length;
  }

  if (current.length > 0) chunks.push(current);
  return chunks;
}

export interface Batcher {
  add(key: string): void;
  /** 立即冲刷当前窗口（测试与页面卸载前使用） */
  flush(): Promise<void>;
}

/**
 * 50ms 微批窗口：去重 + 字典序排序（保证 URL 稳定可被 CDN 缓存），串行执行避免并发打爆后端。
 * load 抛错时静默降级，绝不影响宿主页面。
 */
export function createBatcher(load: (keys: string[]) => Promise<void>, delayMs = 50): Batcher {
  const pending = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> = Promise.resolve();

  function run(): Promise<void> {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    if (pending.size === 0) return running;

    const keys = [...pending].sort();
    pending.clear();
    running = running.then(() => load(keys)).catch(() => undefined);
    return running;
  }

  return {
    add(key: string): void {
      pending.add(key);
      if (timer === undefined) {
        timer = setTimeout(() => {
          void run();
        }, delayMs);
      }
    },
    flush: run,
  };
}
