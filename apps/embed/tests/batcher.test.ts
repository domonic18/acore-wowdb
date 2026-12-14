import { describe, expect, it, vi } from 'vitest';

import { BATCH_MAX_KEYS, chunkKeys, createBatcher } from '../src/batcher.js';

const PREFIX = 'https://db.example.com/api/v1/tooltip/batch?keys=';

describe('chunkKeys', () => {
  it('单批不超过 50 个 key', () => {
    const keys = Array.from({ length: 120 }, (_, i) => `item:${i}`);
    const chunks = chunkKeys(keys, PREFIX);
    expect(chunks).toHaveLength(3);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(BATCH_MAX_KEYS);
    expect(chunks.flat()).toEqual(keys);
  });

  it('URL 长度超过 2KB 时提前分片', () => {
    const keys = Array.from({ length: 10 }, (_, i) => `item:${'9'.repeat(300)}${i}`);
    const chunks = chunkKeys(keys, PREFIX);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(`${PREFIX}${chunk.join(',')}`.length).toBeLessThanOrEqual(2048);
    }
    expect(chunks.flat()).toEqual(keys);
  });

  it('空输入不产生分片', () => {
    expect(chunkKeys([], PREFIX)).toEqual([]);
  });
});

describe('createBatcher', () => {
  it('窗口内去重并按字典序排序后单次加载', async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => undefined);
    const batcher = createBatcher(load, 50);

    batcher.add('spell:2');
    batcher.add('item:1');
    batcher.add('item:1');

    await vi.advanceTimersByTimeAsync(49);
    expect(load).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(['item:1', 'spell:2']);
    vi.useRealTimers();
  });

  it('加载失败时静默降级，不影响后续批次', async () => {
    const load = vi
      .fn<(keys: string[]) => Promise<void>>()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(undefined);
    const batcher = createBatcher(load, 0);

    batcher.add('item:1');
    await batcher.flush();
    batcher.add('item:2');
    await batcher.flush();

    expect(load).toHaveBeenCalledTimes(2);
  });
});
