import { describe, expect, it } from 'vitest';

import { totalPages } from './pagination';

describe('totalPages', () => {
  it.each([
    [0, 20, 1],
    [1, 20, 1],
    [20, 20, 1],
    [21, 20, 2],
    [50, 20, 3],
    [100, 50, 2],
  ])('当 total=%s、pageSize=%s 时应返回 %s', (total, pageSize, expected) => {
    expect(totalPages(total, pageSize)).toBe(expected);
  });
});
