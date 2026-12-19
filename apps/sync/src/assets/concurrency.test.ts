import { describe, expect, it } from 'vitest';

import { mapWithConcurrency } from './concurrency.js';

describe('mapWithConcurrency', () => {
  it('当并发数大于条目数时应全部执行并按输入顺序返回结果', async () => {
    const results = await mapWithConcurrency([3, 1, 2], 8, async (value, index) => {
      return `${index}:${value}`;
    });

    expect(results).toEqual(['0:3', '1:1', '2:2']);
  });

  it('当条目为空时应直接返回空数组', async () => {
    await expect(mapWithConcurrency([], 4, async () => 1)).resolves.toEqual([]);
  });

  it('当条目多于并发数时应保持同时进行的 worker 不超过并发上限', async () => {
    let active = 0;
    let peak = 0;
    const results = await mapWithConcurrency(
      Array.from({ length: 10 }, (_, index) => index),
      3,
      async (value) => {
        active += 1;
        peak = Math.max(peak, active);
        await Promise.resolve();
        active -= 1;
        return value * 2;
      },
    );

    expect(peak).toBe(3);
    expect(results).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18]);
  });
});
