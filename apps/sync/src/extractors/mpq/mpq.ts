import { open, type FileHandle } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

/**
 * 最小 MPQ（3.3.5a，formatVersion 0）只读解析器：哈希表 / 块表解密、大小写不敏感文件名查找、
 * 未压缩与 zlib 压缩扇区（mask 0x02）解压。加密 / implode / 其它压缩算法一律按「缺文件」返回 null。
 */

const HASH_TABLE_ENTRY_SIZE = 16;
const BLOCK_TABLE_ENTRY_SIZE = 16;
const HASH_FREE = 0xffffffff;
const HASH_DELETED = 0xfffffffe;

const FLAG_IMPLODE = 0x00000100;
const FLAG_COMPRESS = 0x00000200;
const FLAG_ENCRYPTED = 0x00010000;
const FLAG_FIX_KEY = 0x00020000;
const FLAG_PATCH_FILE = 0x00040000;
const FLAG_SINGLE_UNIT = 0x01000000;
const FLAG_DELETE_MARKER = 0x02000000;
const FLAG_EXISTS = 0x80000000;

const COMPRESSION_ZLIB = 0x02;

function buildCryptTable(): Uint32Array {
  const table = new Uint32Array(0x500);
  let seed = 0x00100001;
  for (let index1 = 0; index1 < 0x100; index1++) {
    let index2 = index1;
    for (let i = 0; i < 5; i++) {
      seed = (seed * 125 + 3) % 0x2aaaab;
      const temp1 = (seed & 0xffff) << 16;
      seed = (seed * 125 + 3) % 0x2aaaab;
      const temp2 = seed & 0xffff;
      table[index2] = (temp1 | temp2) >>> 0;
      index2 += 0x100;
    }
  }
  return table;
}

const CRYPT_TABLE = buildCryptTable();

/** 标准 MPQ 字符串哈希；hashType：0 表偏移 / 1 nameA / 2 nameB / 3 文件密钥 */
export function hashString(name: string, hashType: number): number {
  const upper = name.replace(/\//g, '\\').toUpperCase();
  let seed1 = 0x7fed7fed;
  let seed2 = 0xeeeeeeee;
  for (let i = 0; i < upper.length; i++) {
    const ch = upper.charCodeAt(i) & 0xff;
    seed1 = (CRYPT_TABLE[hashType * 0x100 + ch]! ^ (seed1 + seed2)) >>> 0;
    seed2 = (ch + seed1 + seed2 + (seed2 << 5) + 3) >>> 0;
  }
  return seed1 >>> 0;
}

/** MPQ 块加密（哈希表 / 块表）：密钥演化使用明文 */
export function encryptWords(words: Uint32Array, key1: number, key2: number): void {
  let seed1 = key1 >>> 0;
  let seed2 = key2 >>> 0;
  for (let i = 0; i < words.length; i++) {
    seed2 = (seed2 + CRYPT_TABLE[0x400 + (seed1 & 0xff)]!) >>> 0;
    const plain = words[i]!;
    words[i] = (plain ^ ((seed1 + seed2) >>> 0)) >>> 0;
    seed1 = (((~seed1 << 0x15) + 0x11111111) | (seed1 >>> 0x0b)) >>> 0;
    seed2 = (plain + seed2 + (seed2 << 5) + 3) >>> 0;
  }
}

function decryptWords(words: Uint32Array, key1: number, key2: number): void {
  let seed1 = key1 >>> 0;
  let seed2 = key2 >>> 0;
  for (let i = 0; i < words.length; i++) {
    seed2 = (seed2 + CRYPT_TABLE[0x400 + (seed1 & 0xff)]!) >>> 0;
    const plain = (words[i]! ^ ((seed1 + seed2) >>> 0)) >>> 0;
    words[i] = plain;
    seed1 = (((~seed1 << 0x15) + 0x11111111) | (seed1 >>> 0x0b)) >>> 0;
    seed2 = (plain + seed2 + (seed2 << 5) + 3) >>> 0;
  }
}

/**
 * read(2) 的 length 是 Int32，超过 2^31-1 会触发 Node 原生断言直接 abort（进程整体退出），
 * 必须在进入原生层前拦住。
 */
const MAX_NATIVE_READ_LENGTH = 0x7fffffff;
const MAX_FILE_SIZE = 512 * 1024 * 1024;

async function readExact(handle: FileHandle, position: number, length: number): Promise<Buffer> {
  if (
    !Number.isSafeInteger(position) ||
    position < 0 ||
    !Number.isSafeInteger(length) ||
    length < 0 ||
    length > MAX_NATIVE_READ_LENGTH
  ) {
    throw new Error(`MPQ 读取参数非法：position=${position} length=${length}`);
  }
  const buffer = Buffer.alloc(length);
  let filled = 0;
  while (filled < length) {
    const { bytesRead } = await handle.read(buffer, filled, length - filled, position + filled);
    if (bytesRead === 0) {
      throw new Error(`MPQ 读取越界：position=${position} length=${length}`);
    }
    filled += bytesRead;
  }
  return buffer;
}

interface MpqHeader {
  readonly headerOffset: number;
  readonly sectorSize: number;
  readonly hashTableOrigin: number;
  readonly blockTableOrigin: number;
  readonly hashTableSize: number;
  readonly blockTableSize: number;
}

function parseHeader(probe: Buffer, fileSize: number, path: string): MpqHeader {
  let headerOffset = -1;
  for (const candidate of [0, 0x200]) {
    if (candidate + 32 <= probe.length && probe.readUInt32LE(candidate) === 0x1a51504d) {
      headerOffset = candidate;
      break;
    }
  }
  if (headerOffset < 0) throw new Error(`不是有效的 MPQ 归档：${path}`);
  const formatVersion = probe.readUInt16LE(headerOffset + 12);
  // v1 扩展头（44 字节）追加 hash/block 表偏移高 16 位（wow 3.3.5a 归档为 v1）
  if (formatVersion !== 0 && formatVersion !== 1) {
    throw new Error(`不支持的 MPQ 版本 ${formatVersion}（仅支持 formatVersion 0/1）：${path}`);
  }
  const sectorSizeShift = probe.readUInt16LE(headerOffset + 14);
  if (sectorSizeShift > 10) {
    throw new Error(`MPQ 扇区大小异常（shift=${sectorSizeShift}）：${path}`);
  }
  const hashTablePos = probe.readUInt32LE(headerOffset + 16);
  const blockTablePos = probe.readUInt32LE(headerOffset + 20);
  const hashTableSize = probe.readUInt32LE(headerOffset + 24);
  const blockTableSize = probe.readUInt32LE(headerOffset + 28);
  const hashTablePosHi = formatVersion >= 1 ? probe.readUInt16LE(headerOffset + 40) : 0;
  const blockTablePosHi = formatVersion >= 1 ? probe.readUInt16LE(headerOffset + 42) : 0;
  const hashTableOrigin = headerOffset + hashTablePos + hashTablePosHi * 2 ** 32;
  const blockTableOrigin = headerOffset + blockTablePos + blockTablePosHi * 2 ** 32;
  if (
    hashTableOrigin + hashTableSize * HASH_TABLE_ENTRY_SIZE > fileSize ||
    blockTableOrigin + blockTableSize * BLOCK_TABLE_ENTRY_SIZE > fileSize
  ) {
    throw new Error(`MPQ 表越界：${path}`);
  }
  return {
    headerOffset,
    sectorSize: 512 << sectorSizeShift,
    hashTableOrigin,
    blockTableOrigin,
    hashTableSize,
    blockTableSize,
  };
}

function decompressFile(
  data: Buffer,
  fileSize: number,
  blockFlags: number,
  sectorSize: number,
): Buffer | null {
  if (fileSize === 0) return Buffer.alloc(0);
  if ((blockFlags & FLAG_COMPRESS) === 0) {
    if (data.length < fileSize) return null;
    return Buffer.from(data.subarray(0, fileSize));
  }
  if ((blockFlags & FLAG_SINGLE_UNIT) !== 0) {
    if (data.length < 1) return null;
    const mask = data[0]!;
    if (mask === 0) {
      const payload = data.subarray(1);
      return payload.length >= fileSize ? Buffer.from(payload.subarray(0, fileSize)) : null;
    }
    if (mask !== COMPRESSION_ZLIB) return null;
    const inflated = inflateSync(data.subarray(1));
    return inflated.length === fileSize ? inflated : null;
  }

  const sectorCount = Math.ceil(fileSize / sectorSize);
  const offsetTableSize = (sectorCount + 1) * 4;
  if (data.length < offsetTableSize) return null;
  const offsets: number[] = [];
  for (let i = 0; i <= sectorCount; i++) offsets.push(data.readUInt32LE(i * 4));
  const out = Buffer.alloc(fileSize);
  for (let sector = 0; sector < sectorCount; sector++) {
    const start = offsets[sector]!;
    const end = offsets[sector + 1]!;
    if (start < offsetTableSize || end < start || end > data.length) return null;
    const expected = Math.min(sectorSize, fileSize - sector * sectorSize);
    const slice = data.subarray(start, end);
    const outOffset = sector * sectorSize;
    if (slice.length === expected) {
      slice.copy(out, outOffset);
      continue;
    }
    if (slice.length === 0) return null;
    const mask = slice[0]!;
    const payload = slice.subarray(1);
    if (mask === 0) {
      if (payload.length < expected) return null;
      payload.copy(out, outOffset, 0, expected);
    } else if (mask === COMPRESSION_ZLIB) {
      const inflated = inflateSync(payload);
      if (inflated.length !== expected) return null;
      inflated.copy(out, outOffset);
    } else {
      return null;
    }
  }
  return out;
}

export class MpqArchive {
  private constructor(
    private readonly handle: FileHandle,
    readonly path: string,
    private readonly header: MpqHeader,
    private readonly archiveSize: number,
    private readonly hashWords: Uint32Array,
    private readonly blockWords: Uint32Array,
  ) {}

  static async open(path: string): Promise<MpqArchive> {
    const handle = await open(path, 'r');
    try {
      const { size } = await handle.stat();
      const probeLength = Math.min(size, 0x400);
      const probe = await readExact(handle, 0, probeLength);
      const header = parseHeader(probe, size, path);

      const hashBuffer = await readExact(
        handle,
        header.hashTableOrigin,
        header.hashTableSize * HASH_TABLE_ENTRY_SIZE,
      );
      const hashWords = new Uint32Array(
        hashBuffer.buffer,
        hashBuffer.byteOffset,
        hashBuffer.byteLength / 4,
      );
      decryptWords(hashWords, hashString('(hash table)', 3), header.hashTableOrigin);

      const blockBuffer = await readExact(
        handle,
        header.blockTableOrigin,
        header.blockTableSize * BLOCK_TABLE_ENTRY_SIZE,
      );
      const blockWords = new Uint32Array(
        blockBuffer.buffer,
        blockBuffer.byteOffset,
        blockBuffer.byteLength / 4,
      );
      decryptWords(blockWords, hashString('(block table)', 3), header.blockTableOrigin);
      return new MpqArchive(handle, path, header, size, hashWords, blockWords);
    } catch (error) {
      await handle.close().catch(() => undefined);
      throw error;
    }
  }

  get hashTableSize(): number {
    return this.header.hashTableSize;
  }

  get blockTableSize(): number {
    return this.header.blockTableSize;
  }

  private findBlockIndex(name: string): number | null {
    const size = this.header.hashTableSize;
    if (size === 0) return null;
    const hashA = hashString(name, 1);
    const hashB = hashString(name, 2);
    let index = hashString(name, 0) % size;
    // 实测 3.3.5a 归档为线性探测（冲突槽位紧邻，687/687 碰撞条目验证），不是教科书里的 hashA 步长
    for (let probe = 0; probe < size; probe++) {
      const base = index * 4;
      const blockIndex = this.hashWords[base + 3]!;
      if (blockIndex === HASH_FREE) return null;
      if (blockIndex !== HASH_DELETED) {
        const entryA = this.hashWords[base]!;
        const entryB = this.hashWords[base + 1]!;
        const locale = this.hashWords[base + 2]! & 0xffff;
        if (entryA === hashA && entryB === hashB && locale === 0) return blockIndex;
      }
      index = (index + 1) % size;
    }
    return null;
  }

  /** 读取归档内文件（路径大小写不敏感、`/` 与 `\` 等价）；不存在或编码不支持返回 null */
  async readFile(name: string): Promise<Buffer | null> {
    const blockIndex = this.findBlockIndex(name);
    if (blockIndex === null || blockIndex >= this.header.blockTableSize) return null;
    const base = blockIndex * 4;
    const filePos = this.blockWords[base]!;
    const compressedSize = this.blockWords[base + 1]!;
    const fileSize = this.blockWords[base + 2]!;
    const flags = this.blockWords[base + 3]!;
    if ((flags & FLAG_EXISTS) === 0 || (flags & FLAG_DELETE_MARKER) !== 0) return null;
    if (
      (flags & FLAG_ENCRYPTED) !== 0 ||
      (flags & FLAG_FIX_KEY) !== 0 ||
      (flags & FLAG_IMPLODE) !== 0 ||
      (flags & FLAG_PATCH_FILE) !== 0
    ) {
      return null;
    }
    if (compressedSize === 0 && fileSize > 0) return null;
    // 部分 3.3.5a 归档开头若干块表条目损坏（指针 / 长度越界），必须先对照真实文件尺寸，
    // 否则会把垃圾长度传进原生读取
    const dataOffset = this.header.headerOffset + filePos;
    if (dataOffset < this.header.headerOffset) return null;
    if (fileSize > MAX_FILE_SIZE) return null;
    if (compressedSize > this.archiveSize - dataOffset) return null;
    const data = await readExact(this.handle, dataOffset, compressedSize);
    try {
      return decompressFile(data, fileSize, flags, this.header.sectorSize);
    } catch {
      // zlib 流损坏按缺文件处理：单个坏文件不应中断整轮资产上传
      return null;
    }
  }

  async close(): Promise<void> {
    await this.handle.close();
  }
}
