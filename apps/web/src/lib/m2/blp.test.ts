import { describe, expect, it } from 'vitest';

import { decodeBlp } from './blp';

const DATA_OFFSET = 1172;

interface BlpOptions {
  colorEncoding: number;
  alphaDepth: number;
  alphaEncoding: number;
  width: number;
  height: number;
  palette?: Array<[number, number, number, number]>;
  data: Uint8Array;
}

function makeBlp(options: BlpOptions): Uint8Array {
  const bytes = new Uint8Array(DATA_OFFSET + options.data.length);
  const view = new DataView(bytes.buffer);
  bytes.set([0x42, 0x4c, 0x50, 0x32], 0);
  view.setUint32(4, 0, true);
  bytes[8] = options.colorEncoding;
  bytes[9] = options.alphaDepth;
  bytes[10] = options.alphaEncoding;
  bytes[11] = 0;
  view.setUint32(12, options.width, true);
  view.setUint32(16, options.height, true);
  view.setUint32(20, DATA_OFFSET, true);
  view.setUint32(84, options.data.length, true);
  options.palette?.forEach((bgra, i) => {
    const offset = 148 + i * 4;
    bytes[offset] = bgra[0];
    bytes[offset + 1] = bgra[1];
    bytes[offset + 2] = bgra[2];
    bytes[offset + 3] = bgra[3];
  });
  bytes.set(options.data, DATA_OFFSET);
  return bytes;
}

function pixelAt(rgba: Uint8Array, width: number, x: number, y: number): number[] {
  const offset = (y * width + x) * 4;
  return Array.from(rgba.slice(offset, offset + 4));
}

function makeDxtColorBlock(c0: number, c1: number, indices: number[]): number[] {
  return [c0 & 0xff, (c0 >> 8) & 0xff, c1 & 0xff, (c1 >> 8) & 0xff, ...indices];
}

describe('decodeBlp', () => {
  it('当 BLP2 头 type 为 1（BLP 数据区）时应按 colorEncoding 正常解码', () => {
    const bytes = makeBlp({
      colorEncoding: 1,
      alphaDepth: 0,
      alphaEncoding: 0,
      width: 1,
      height: 1,
      palette: [[30, 20, 10, 255]],
      data: new Uint8Array([0]),
    });
    new DataView(bytes.buffer).setUint32(4, 1, true);

    const decoded = decodeBlp(bytes);

    expect(decoded).not.toBeNull();
    expect(pixelAt(decoded!.rgba, 1, 0, 0)).toEqual([10, 20, 30, 255]);
  });

  it('当解码 2x2 调色板 8 位透明度贴图时应还原 BGRA 调色板与 alpha 平面', () => {
    const data = new Uint8Array([0, 1, 2, 0, 10, 20, 30, 255]);
    const decoded = decodeBlp(
      makeBlp({
        colorEncoding: 1,
        alphaDepth: 8,
        alphaEncoding: 0,
        width: 2,
        height: 2,
        palette: [
          [0, 0, 255, 255],
          [0, 255, 0, 255],
          [255, 0, 0, 255],
        ],
        data,
      }),
    );

    expect(decoded).not.toBeNull();
    expect(decoded?.width).toBe(2);
    expect(decoded?.height).toBe(2);
    expect(pixelAt(decoded!.rgba, 2, 0, 0)).toEqual([255, 0, 0, 10]);
    expect(pixelAt(decoded!.rgba, 2, 1, 0)).toEqual([0, 255, 0, 20]);
    expect(pixelAt(decoded!.rgba, 2, 0, 1)).toEqual([0, 0, 255, 30]);
    expect(pixelAt(decoded!.rgba, 2, 1, 1)).toEqual([255, 0, 0, 255]);
  });

  it('当解码 1x2 调色板 4 位打包透明度贴图时应先取低半字节', () => {
    const data = new Uint8Array([0, 0, 0x8f]);
    const decoded = decodeBlp(
      makeBlp({
        colorEncoding: 1,
        alphaDepth: 4,
        alphaEncoding: 0,
        width: 2,
        height: 1,
        palette: [[0, 0, 255, 255]],
        data,
      }),
    );

    expect(decoded).not.toBeNull();
    expect(pixelAt(decoded!.rgba, 2, 0, 0)[3]).toBe(0xf * 17);
    expect(pixelAt(decoded!.rgba, 2, 1, 0)[3]).toBe(0x8 * 17);
  });

  it('当解码 DXT1 4x4 纯色块时应输出不透明红色', () => {
    const block = makeDxtColorBlock(0xf800, 0xf800, [0, 0, 0, 0]);
    const decoded = decodeBlp(
      makeBlp({
        colorEncoding: 2,
        alphaDepth: 0,
        alphaEncoding: 0,
        width: 4,
        height: 4,
        data: new Uint8Array(block),
      }),
    );

    expect(decoded).not.toBeNull();
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        expect(pixelAt(decoded!.rgba, 4, x, y)).toEqual([255, 0, 0, 255]);
      }
    }
  });

  it('当 DXT1 色块处于三色模式且索引为 3 时应输出透明像素', () => {
    const block = makeDxtColorBlock(0xf800, 0xf800, [0xff, 0xff, 0xff, 0xff]);
    const decoded = decodeBlp(
      makeBlp({
        colorEncoding: 2,
        alphaDepth: 0,
        alphaEncoding: 0,
        width: 4,
        height: 4,
        data: new Uint8Array(block),
      }),
    );

    expect(decoded).not.toBeNull();
    expect(pixelAt(decoded!.rgba, 4, 0, 0)).toEqual([0, 0, 0, 0]);
  });

  it('当解码 DXT3 4x4 时应按 4 位显式 alpha 还原每像素透明度', () => {
    const alpha = [0xef, 0xcd, 0, 0, 0, 0, 0, 0];
    const data = new Uint8Array([...alpha, ...makeDxtColorBlock(0xf800, 0xf800, [0, 0, 0, 0])]);
    const decoded = decodeBlp(
      makeBlp({
        colorEncoding: 2,
        alphaDepth: 8,
        alphaEncoding: 1,
        width: 4,
        height: 4,
        data,
      }),
    );

    expect(decoded).not.toBeNull();
    expect(pixelAt(decoded!.rgba, 4, 0, 0)).toEqual([255, 0, 0, 0xff]);
    expect(pixelAt(decoded!.rgba, 4, 1, 0)).toEqual([255, 0, 0, 0xee]);
    expect(pixelAt(decoded!.rgba, 4, 2, 0)).toEqual([255, 0, 0, 0xdd]);
    expect(pixelAt(decoded!.rgba, 4, 3, 0)).toEqual([255, 0, 0, 0xcc]);
    expect(pixelAt(decoded!.rgba, 4, 0, 1)).toEqual([255, 0, 0, 0]);
  });

  it('当解码 DXT5 4x4 时应按 8 值插值调色板解包 3 位 alpha 索引', () => {
    const indices = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7];
    let packed = 0n;
    for (let i = 0; i < 16; i++) {
      packed |= BigInt(indices[i]!) << BigInt(3 * i);
    }
    const alphaBytes = [255, 0];
    for (let i = 0; i < 6; i++) {
      alphaBytes.push(Number((packed >> BigInt(8 * i)) & 0xffn));
    }
    const data = new Uint8Array([
      ...alphaBytes,
      ...makeDxtColorBlock(0xf800, 0xf800, [0, 0, 0, 0]),
    ]);
    const decoded = decodeBlp(
      makeBlp({
        colorEncoding: 2,
        alphaDepth: 8,
        alphaEncoding: 7,
        width: 4,
        height: 4,
        data,
      }),
    );

    const expectedAlphas = [255, 0, 219, 182, 146, 109, 73, 36];
    expect(decoded).not.toBeNull();
    for (let i = 0; i < 8; i++) {
      const x = i % 4;
      const y = Math.floor(i / 4);
      expect(pixelAt(decoded!.rgba, 4, x, y)).toEqual([255, 0, 0, expectedAlphas[i]]);
    }
  });

  it('当解码 2x1 BGRA 原始贴图时应交换红蓝通道', () => {
    const decoded = decodeBlp(
      makeBlp({
        colorEncoding: 3,
        alphaDepth: 8,
        alphaEncoding: 0,
        width: 2,
        height: 1,
        data: new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]),
      }),
    );

    expect(decoded).not.toBeNull();
    expect(pixelAt(decoded!.rgba, 2, 0, 0)).toEqual([30, 20, 10, 40]);
    expect(pixelAt(decoded!.rgba, 2, 1, 0)).toEqual([70, 60, 50, 80]);
  });

  it.each([
    ['magic 非 BLP2', new Uint8Array(2000)],
    [
      '颜色编码未知',
      makeBlp({
        colorEncoding: 9,
        alphaDepth: 0,
        alphaEncoding: 0,
        width: 4,
        height: 4,
        data: new Uint8Array(8),
      }),
    ],
    [
      '数据类型未知',
      (() => {
        const bytes = makeBlp({
          colorEncoding: 1,
          alphaDepth: 0,
          alphaEncoding: 0,
          width: 1,
          height: 1,
          data: new Uint8Array(1),
        });
        new DataView(bytes.buffer).setUint32(4, 2, true);
        return bytes;
      })(),
    ],
    [
      '数据区截断',
      (() => {
        const bytes = makeBlp({
          colorEncoding: 1,
          alphaDepth: 8,
          alphaEncoding: 0,
          width: 2,
          height: 2,
          palette: [[0, 0, 255, 255]],
          data: new Uint8Array(4),
        });
        return bytes.slice(0, DATA_OFFSET + 4);
      })(),
    ],
    [
      'DXT alphaEncoding 不支持',
      makeBlp({
        colorEncoding: 2,
        alphaDepth: 8,
        alphaEncoding: 3,
        width: 4,
        height: 4,
        data: new Uint8Array(16),
      }),
    ],
  ])('当输入%s时应返回 null', (_label, buffer) => {
    expect(decodeBlp(buffer)).toBeNull();
  });
});
