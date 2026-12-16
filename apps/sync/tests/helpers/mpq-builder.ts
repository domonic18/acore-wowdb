import { deflateSync } from 'node:zlib';

import { encryptWords, hashString } from '../../src/assets/mpq.js';

/**
 * 单测用最小 MPQ 归档编码器：合成合法哈希表 / 块表（标准加密）与多种文件编码，
 * 供 mpq.test.ts 与 sound-extractor.test.ts 零真实归档依赖地验证解析路径。
 */

export type MpqFixtureEncoding =
  'stored' | 'stored-single' | 'zlib' | 'sectors' | 'unsupported-mask' | 'encrypted';

export interface MpqFixtureFile {
  /** 归档内路径（`\` 分隔，大小写任意） */
  readonly name: string;
  readonly data: Buffer;
  readonly encoding?: MpqFixtureEncoding;
  /** 直接覆写块表条目字段，用于合成损坏条目（模拟真实归档的越界指针 / 长度） */
  readonly blockOverride?: {
    readonly filePos?: number;
    readonly compressedSize?: number;
    readonly fileSize?: number;
  };
}

export interface MpqFixtureOptions {
  readonly headerOffset?: 0 | 0x200;
}

const FLAG_COMPRESS = 0x00000200;
const FLAG_ENCRYPTED = 0x00010000;
const FLAG_SINGLE_UNIT = 0x01000000;
const FLAG_EXISTS = 0x80000000;
const FLAG_FREE = 0xffffffff;
const SECTOR_SIZE = 512;

interface EncodedFile {
  readonly payload: Buffer;
  readonly fileSize: number;
  readonly flags: number;
}

function encodeFile(file: MpqFixtureFile): EncodedFile {
  const encoding = file.encoding ?? 'stored';
  const data = file.data;
  switch (encoding) {
    case 'stored':
      return { payload: data, fileSize: data.length, flags: FLAG_EXISTS };
    case 'stored-single':
      return {
        payload: data,
        fileSize: data.length,
        flags: FLAG_EXISTS | FLAG_SINGLE_UNIT,
      };
    case 'zlib':
      return {
        payload: Buffer.concat([Buffer.from([0x02]), deflateSync(data)]),
        fileSize: data.length,
        flags: FLAG_EXISTS | FLAG_COMPRESS | FLAG_SINGLE_UNIT,
      };
    case 'encrypted':
      return { payload: data, fileSize: data.length, flags: FLAG_EXISTS | FLAG_ENCRYPTED };
    case 'unsupported-mask':
      return {
        payload: Buffer.concat([Buffer.from([0x08]), data]),
        fileSize: data.length,
        flags: FLAG_EXISTS | FLAG_COMPRESS | FLAG_SINGLE_UNIT,
      };
    case 'sectors': {
      const sectorCount = Math.ceil(data.length / SECTOR_SIZE);
      const sectors: Buffer[] = [];
      for (let i = 0; i < sectorCount; i++) {
        const chunk = data.subarray(i * SECTOR_SIZE, (i + 1) * SECTOR_SIZE);
        // 中间扇区保持原样存储（长度恰等于未压缩扇区大小），首尾扇区 zlib 压缩
        if (i === 1) sectors.push(chunk);
        else sectors.push(Buffer.concat([Buffer.from([0x02]), deflateSync(chunk)]));
      }
      const table = Buffer.alloc((sectorCount + 1) * 4);
      let offset = table.length;
      for (let i = 0; i < sectorCount; i++) {
        table.writeUInt32LE(offset, i * 4);
        offset += sectors[i]!.length;
      }
      table.writeUInt32LE(offset, sectorCount * 4);
      return {
        payload: Buffer.concat([table, ...sectors]),
        fileSize: data.length,
        flags: FLAG_EXISTS | FLAG_COMPRESS,
      };
    }
  }
}

function wordsOf(buffer: Buffer): Uint32Array {
  return new Uint32Array(buffer.buffer, buffer.byteOffset, buffer.byteLength / 4);
}

/** 合成一个 formatVersion 0 的最小 MPQ 归档 */
export function buildMpq(
  files: readonly MpqFixtureFile[],
  options: MpqFixtureOptions = {},
): Buffer {
  const headerOffset = options.headerOffset ?? 0;
  const headerSize = 32;
  const encoded = files.map((file) => ({ file, encoded: encodeFile(file) }));

  const blobs: Buffer[] = [];
  const blockEntries: {
    filePos: number;
    compressedSize: number;
    fileSize: number;
    flags: number;
  }[] = [];
  let cursor = headerOffset + headerSize;
  for (const { file, encoded: item } of encoded) {
    const filePos = cursor - headerOffset;
    blobs.push(item.payload);
    blockEntries.push({
      filePos: file.blockOverride?.filePos ?? filePos,
      compressedSize: file.blockOverride?.compressedSize ?? item.payload.length,
      fileSize: file.blockOverride?.fileSize ?? item.fileSize,
      flags: item.flags,
    });
    cursor += item.payload.length;
  }
  const hashTableSize = Math.max(16, 2 ** Math.ceil(Math.log2(Math.max(1, files.length * 2))));
  const hashTableOrigin = cursor;
  const blockTableOrigin = hashTableOrigin + hashTableSize * 16;
  const archiveSize = blockTableOrigin + blockEntries.length * 16;

  const hashTable = Buffer.alloc(hashTableSize * 16);
  const hashWords = wordsOf(hashTable);
  for (let i = 0; i < hashTableSize; i++) hashWords[i * 4 + 3] = FLAG_FREE;
  for (const [index, file] of files.entries()) {
    const hashA = hashString(file.name, 1);
    const hashB = hashString(file.name, 2);
    let slot = hashString(file.name, 0) % hashTableSize;
    const step = 1 + (hashA % (hashTableSize - 1));
    while (hashWords[slot * 4 + 3] !== FLAG_FREE) {
      slot = (slot + step) % hashTableSize;
    }
    hashWords[slot * 4] = hashA;
    hashWords[slot * 4 + 1] = hashB;
    // locale(低 16) + platform(高 16) = 0
    hashWords[slot * 4 + 2] = 0;
    hashWords[slot * 4 + 3] = index;
  }
  encryptWords(hashWords, hashString('(hash table)', 3), hashTableOrigin);

  const blockTable = Buffer.alloc(blockEntries.length * 16);
  const blockWords = wordsOf(blockTable);
  for (const [index, entry] of blockEntries.entries()) {
    blockWords[index * 4] = entry.filePos;
    blockWords[index * 4 + 1] = entry.compressedSize;
    blockWords[index * 4 + 2] = entry.fileSize;
    blockWords[index * 4 + 3] = entry.flags;
  }
  encryptWords(blockWords, hashString('(block table)', 3), blockTableOrigin);

  const header = Buffer.alloc(headerSize);
  header.writeUInt32LE(0x1a51504d, 0);
  header.writeUInt32LE(headerSize, 4);
  header.writeUInt32LE(archiveSize, 8);
  header.writeUInt16LE(0, 12);
  header.writeUInt16LE(0, 14);
  header.writeUInt32LE(hashTableOrigin - headerOffset, 16);
  header.writeUInt32LE(blockTableOrigin - headerOffset, 20);
  header.writeUInt32LE(hashTableSize, 24);
  header.writeUInt32LE(blockEntries.length, 28);

  const prefix = Buffer.alloc(headerOffset);
  return Buffer.concat([prefix, header, ...blobs, hashTable, blockTable]);
}
