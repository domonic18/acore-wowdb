export interface DecodedBlp {
  width: number;
  height: number;
  rgba: Uint8Array<ArrayBuffer>;
}

const BLP_MAGIC = 0x32504c42; // "BLP2"
const HEADER_SIZE = 148;
const PALETTE_OFFSET = 148;
const PALETTE_SIZE = 1024;
const MIP_DATA_FALLBACK_OFFSET = HEADER_SIZE + PALETTE_SIZE;

const COLOR_ENCODING_PALETTE = 1;
const COLOR_ENCODING_DXT = 2;
const COLOR_ENCODING_BGRA = 3;

const ALPHA_ENCODING_DXT1 = 0;
const ALPHA_ENCODING_DXT3 = 1;
const ALPHA_ENCODING_DXT5 = 7;

function toBytes(buffer: ArrayBuffer | Uint8Array): Uint8Array {
  return buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
}

function decodePaletted(
  bytes: Uint8Array,
  view: DataView,
  width: number,
  height: number,
  alphaDepth: number,
  dataOffset: number,
): DecodedBlp | null {
  const pixelCount = width * height;
  let alphaByteLength: number;
  switch (alphaDepth) {
    case 0:
      alphaByteLength = 0;
      break;
    case 8:
      alphaByteLength = pixelCount;
      break;
    case 4:
      alphaByteLength = height * Math.ceil(width / 2);
      break;
    case 1:
      alphaByteLength = height * Math.ceil(width / 8);
      break;
    default:
      return null;
  }

  if (dataOffset + pixelCount + alphaByteLength > bytes.length) {
    return null;
  }

  const paletteOffset = PALETTE_OFFSET;
  if (paletteOffset + PALETTE_SIZE > bytes.length) {
    return null;
  }

  const alphaOffset = dataOffset + pixelCount;
  const rgba = new Uint8Array(pixelCount * 4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = y * width + x;
      const paletteIndex = bytes[dataOffset + pixel] ?? 0;
      const pal = paletteOffset + paletteIndex * 4;
      const out = pixel * 4;
      rgba[out] = bytes[pal + 2] ?? 0;
      rgba[out + 1] = bytes[pal + 1] ?? 0;
      rgba[out + 2] = bytes[pal] ?? 0;

      let alpha = 255;
      if (alphaDepth === 8) {
        alpha = bytes[alphaOffset + pixel] ?? 255;
      } else if (alphaDepth === 4) {
        const packed = bytes[alphaOffset + y * Math.ceil(width / 2) + (x >> 1)] ?? 0;
        const nibble = x % 2 === 0 ? packed & 0x0f : (packed >> 4) & 0x0f;
        alpha = nibble * 17;
      } else if (alphaDepth === 1) {
        const packed = bytes[alphaOffset + y * Math.ceil(width / 8) + (x >> 3)] ?? 0;
        alpha = (packed >> (x % 8)) & 1 ? 255 : 0;
      }
      rgba[out + 3] = alpha;
    }
  }

  return { width, height, rgba };
}

function rgb565ToRgb(color: number): [number, number, number] {
  const r = (color >> 11) & 0x1f;
  const g = (color >> 5) & 0x3f;
  const b = color & 0x1f;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
}

function buildColorPalette(view: DataView, offset: number, fourColorMode: boolean): number[] {
  const c0 = view.getUint16(offset, true);
  const c1 = view.getUint16(offset + 2, true);
  const rgb0 = rgb565ToRgb(c0);
  const rgb1 = rgb565ToRgb(c1);
  const palette: number[] = [rgb0[0]!, rgb0[1]!, rgb0[2]!, 255, rgb1[0]!, rgb1[1]!, rgb1[2]!, 255];

  if (fourColorMode || c0 > c1) {
    for (let i = 0; i < 3; i++) {
      palette[8 + i] = Math.floor((2 * rgb0[i]! + rgb1[i]!) / 3);
      palette[12 + i] = Math.floor((rgb0[i]! + 2 * rgb1[i]!) / 3);
    }
    palette[11] = 255;
    palette[15] = 255;
  } else {
    for (let i = 0; i < 3; i++) {
      palette[8 + i] = Math.floor((rgb0[i]! + rgb1[i]!) / 2);
    }
    palette[11] = 255;
    palette[12] = 0;
    palette[13] = 0;
    palette[14] = 0;
    palette[15] = 0;
  }
  return palette;
}

function decodeDxt(
  bytes: Uint8Array,
  view: DataView,
  width: number,
  height: number,
  alphaEncoding: number,
  dataOffset: number,
): DecodedBlp | null {
  if (
    alphaEncoding !== ALPHA_ENCODING_DXT1 &&
    alphaEncoding !== ALPHA_ENCODING_DXT3 &&
    alphaEncoding !== ALPHA_ENCODING_DXT5
  ) {
    return null;
  }

  const colorBlockSize = 8;
  const blockSize = alphaEncoding === ALPHA_ENCODING_DXT1 ? 8 : 16;
  const blocksX = Math.ceil(width / 4);
  const blocksY = Math.ceil(height / 4);
  if (dataOffset + blocksX * blocksY * blockSize > bytes.length) {
    return null;
  }

  const rgba = new Uint8Array(width * height * 4);
  let cursor = dataOffset;

  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      const alphaData = new Uint8Array(16).fill(255);

      if (alphaEncoding === ALPHA_ENCODING_DXT3) {
        for (let i = 0; i < 8; i++) {
          const byte = bytes[cursor + i] ?? 0;
          alphaData[i * 2] = (byte & 0x0f) * 17;
          alphaData[i * 2 + 1] = ((byte >> 4) & 0x0f) * 17;
        }
        cursor += 8;
      } else if (alphaEncoding === ALPHA_ENCODING_DXT5) {
        const a0 = bytes[cursor] ?? 0;
        const a1 = bytes[cursor + 1] ?? 0;
        const alphaValues = new Array<number>(8);
        alphaValues[0] = a0;
        alphaValues[1] = a1;
        if (a0 > a1) {
          for (let i = 1; i <= 6; i++) {
            alphaValues[i + 1] = Math.round(((7 - i) * a0 + i * a1) / 7);
          }
        } else {
          for (let i = 1; i <= 4; i++) {
            alphaValues[i + 1] = Math.round(((5 - i) * a0 + i * a1) / 5);
          }
          alphaValues[6] = 0;
          alphaValues[7] = 255;
        }
        // 48 bit 小端打包 16 个 3 bit 索引：低 24 位 = 像素 0..7，其余 = 像素 8..15
        const low32 = view.getUint32(cursor + 2, true);
        const high32 = view.getUint16(cursor + 6, true);
        const upper = ((low32 >>> 24) | (high32 << 8)) >>> 0;
        for (let i = 0; i < 16; i++) {
          const index = i < 8 ? (low32 >>> (i * 3)) & 0x7 : (upper >>> ((i - 8) * 3)) & 0x7;
          alphaData[i] = alphaValues[index] ?? 255;
        }
        cursor += 8;
      }

      const colorBlockOffset = cursor;
      const palette = buildColorPalette(
        view,
        colorBlockOffset,
        alphaEncoding !== ALPHA_ENCODING_DXT1,
      );
      cursor += colorBlockSize;

      for (let py = 0; py < 4; py++) {
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          const y = by * 4 + py;
          if (x >= width || y >= height) continue;

          const pixelIndex = py * 4 + px;
          const indexByte = bytes[colorBlockOffset + 4 + (pixelIndex >> 2)] ?? 0;
          const colorIndex = (indexByte >> ((pixelIndex & 3) * 2)) & 0x3;

          const out = (y * width + x) * 4;
          rgba[out] = palette[colorIndex * 4] ?? 0;
          rgba[out + 1] = palette[colorIndex * 4 + 1] ?? 0;
          rgba[out + 2] = palette[colorIndex * 4 + 2] ?? 0;
          rgba[out + 3] =
            alphaEncoding === ALPHA_ENCODING_DXT1
              ? (palette[colorIndex * 4 + 3] ?? 255)
              : (alphaData[pixelIndex] ?? 255);
        }
      }
    }
  }

  return { width, height, rgba };
}

function decodeBgra(
  bytes: Uint8Array,
  width: number,
  height: number,
  dataOffset: number,
): DecodedBlp | null {
  const pixelCount = width * height;
  if (dataOffset + pixelCount * 4 > bytes.length) {
    return null;
  }
  const rgba = new Uint8Array(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    const src = dataOffset + i * 4;
    const dst = i * 4;
    rgba[dst] = bytes[src + 2] ?? 0;
    rgba[dst + 1] = bytes[src + 1] ?? 0;
    rgba[dst + 2] = bytes[src] ?? 0;
    rgba[dst + 3] = bytes[src + 3] ?? 255;
  }
  return { width, height, rgba };
}

export function decodeBlp(buffer: ArrayBuffer | Uint8Array): DecodedBlp | null {
  const bytes = toBytes(buffer);
  if (bytes.length < HEADER_SIZE) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== BLP_MAGIC) {
    return null;
  }

  const fileType = view.getUint32(4, true);
  if (fileType !== 0 && fileType !== 1) {
    return null;
  }

  const colorEncoding = bytes[8] ?? 0;
  const alphaDepth = bytes[9] ?? 0;
  const alphaEncoding = bytes[10] ?? 0;
  const width = view.getUint32(12, true);
  const height = view.getUint32(16, true);
  if (width === 0 || height === 0 || width > 4096 || height > 4096) {
    return null;
  }

  const mipOffset = view.getUint32(20, true);
  const dataOffset = mipOffset > 0 ? mipOffset : MIP_DATA_FALLBACK_OFFSET;
  if (dataOffset >= bytes.length) {
    return null;
  }

  switch (colorEncoding) {
    case COLOR_ENCODING_PALETTE:
      return decodePaletted(bytes, view, width, height, alphaDepth, dataOffset);
    case COLOR_ENCODING_DXT:
      return decodeDxt(bytes, view, width, height, alphaEncoding, dataOffset);
    case COLOR_ENCODING_BGRA:
      return decodeBgra(bytes, width, height, dataOffset);
    default:
      return null;
  }
}
