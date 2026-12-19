import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { createSharpWebpTranscoder } from './webp-transcoder.js';

describe('createSharpWebpTranscoder', () => {
  it('当输入为合法 RGBA 时应输出可被 sharp 回读的 WebP', async () => {
    const transcoder = createSharpWebpTranscoder();
    const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 255, 255, 255, 255, 0]);

    const webp = await transcoder.toWebp({ width: 2, height: 2, rgba }, 'inv_misc_bone_01');

    expect(webp.subarray(0, 4).toString('latin1')).toBe('RIFF');
    expect(webp.subarray(8, 12).toString('latin1')).toBe('WEBP');
    const metadata = await sharp(webp).metadata();
    expect(metadata.format).toBe('webp');
    expect(metadata.width).toBe(2);
    expect(metadata.height).toBe(2);
    expect(metadata.hasAlpha).toBe(true);
  });

  it('当 rgba 长度与 width × height × 4 不符时应抛错并带标签', async () => {
    const transcoder = createSharpWebpTranscoder();

    await expect(
      transcoder.toWebp({ width: 2, height: 2, rgba: new Uint8Array(7) }, 'broken-icon'),
    ).rejects.toThrow('WebP 转码输入尺寸不符（broken-icon）：期望 16 字节，实际 7');
  });
});
