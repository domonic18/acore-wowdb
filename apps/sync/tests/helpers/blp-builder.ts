/**
 * 单测用最小 BLP2 编码器（仅 raw BGRA：colorEncoding 3），
 * 供 mpq-icon-source.test.ts 零真实客户端依赖地验证图标解码路径。
 * 头布局与 apps/web/src/lib/m2/blp.test.ts 的 makeBlp 一致：
 * 148 字节头 + 1024 字节调色板 + 16 级 mip 偏移表 + 16 级 mip 长度表，数据区从 1172 起。
 */
const MIP0_OFFSET_FIELD = 20;
const MIP0_SIZE_FIELD = 84;
const DATA_OFFSET = 1172;

export interface BlpFixtureOptions {
  readonly width: number;
  readonly height: number;
  /** BGRA 像素（每像素 4 字节、行优先），长度必须等于 width × height × 4 */
  readonly bgra: Uint8Array;
}

export function buildBlp(options: BlpFixtureOptions): Buffer {
  if (options.bgra.length !== options.width * options.height * 4) {
    throw new Error('bgra 长度必须等于 width × height × 4');
  }
  const bytes = new Uint8Array(DATA_OFFSET + options.bgra.length);
  const view = new DataView(bytes.buffer);
  bytes.set([0x42, 0x4c, 0x50, 0x32], 0); // 'BLP2'
  view.setUint32(4, 0, true); // 类型 0：BLP 数据区（无 JPEG 头）
  bytes[8] = 3; // colorEncoding 3：BGRA
  bytes[9] = 8; // alphaDepth 8
  bytes[10] = 0; // alphaEncoding 0：alpha 未压缩
  view.setUint32(12, options.width, true);
  view.setUint32(16, options.height, true);
  view.setUint32(MIP0_OFFSET_FIELD, DATA_OFFSET, true);
  view.setUint32(MIP0_SIZE_FIELD, options.bgra.length, true);
  bytes.set(options.bgra, DATA_OFFSET);
  return Buffer.from(bytes.buffer);
}
