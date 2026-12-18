import sharp from 'sharp';

import type { RgbaImage } from './png-transcoder.js';

/** RGBA → WebP 转码（`ICON_SOURCE=mpq` 的图标落盘）；产物扩展名契约 `.webp` 与 acore-res 源一致 */
export interface WebpTranscoder {
  toWebp(image: RgbaImage, label: string): Promise<Buffer>;
}

export function createSharpWebpTranscoder(): WebpTranscoder {
  return {
    async toWebp(image, label) {
      if (image.rgba.length !== image.width * image.height * 4) {
        throw new Error(
          `WebP 转码输入尺寸不符（${label}）：期望 ${image.width * image.height * 4} 字节，实际 ${image.rgba.length}`,
        );
      }
      return sharp(Buffer.from(image.rgba.buffer, image.rgba.byteOffset, image.rgba.byteLength), {
        raw: { width: image.width, height: image.height, channels: 4 },
      })
        .webp({ quality: 80, alphaQuality: 90, effort: 4 })
        .toBuffer();
    },
  };
}
