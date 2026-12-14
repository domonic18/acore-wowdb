import { describe, expect, it } from 'vitest';

import { encodeWdbc } from '../../../tests/helpers/wdbc-builder.js';
import { parseWdbc, WdbcFormatError } from './wdbc.js';

const SAMPLE = encodeWdbc([
  [1, 100, -5, { float: 1.5 }, 'INV_Sword_01'],
  [2, 0, 0, { float: 0 }, ''],
]);

/** 手工构造字符串块含非法 UTF-8 字节的单列表，用于验证 latin-1 回退 */
function buildLatin1Table(rawBytes: number[]): Buffer {
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x43424457, 0);
  header.writeUInt32LE(1, 4);
  header.writeUInt32LE(1, 8);
  header.writeUInt32LE(4, 12);
  header.writeUInt32LE(rawBytes.length + 2, 16);
  const record = Buffer.alloc(4);
  record.writeUInt32LE(1, 0);
  const stringBlock = Buffer.from([0, ...rawBytes, 0]);
  return Buffer.concat([header, record, stringBlock]);
}

/** 把合法文件的 recordSize 改写成非 4 的倍数 */
function withBrokenRecordSize(buffer: Buffer): Buffer {
  const broken = Buffer.from(buffer);
  broken.writeUInt32LE(7, 12);
  return broken;
}

describe('parseWdbc', () => {
  it('当缓冲区为合法 WDBC 时应解析头部与各类型单元格', () => {
    const table = parseWdbc(SAMPLE);
    expect(table.header).toEqual({
      recordCount: 2,
      fieldCount: 5,
      recordSize: 20,
      stringBlockSize: 14,
    });
    expect(table.rowCount).toBe(2);
    expect(table.uint32(0, 0)).toBe(1);
    expect(table.int32(0, 2)).toBe(-5);
    expect(table.float(0, 3)).toBe(1.5);
    expect(table.string(0, 4)).toBe('INV_Sword_01');
    expect(table.string(1, 4)).toBe('');
  });

  it('当字符串偏移为 0 或越界时应返回空串', () => {
    const table = parseWdbc(SAMPLE);
    expect(table.string(1, 4)).toBe('');
    // 偏移 100 远超字符串块大小 14
    const outOfRange = encodeWdbc([[100]]);
    expect(parseWdbc(outOfRange).string(0, 0)).toBe('');
  });

  it('当字符串块含非法 UTF-8 时应回退 latin-1 解码', () => {
    // 0x80 / 0xE9 在 UTF-8 下为非法序列，latin-1 下为控制字符与 é
    const table = parseWdbc(buildLatin1Table([0xe9, 0x61]));
    expect(table.string(0, 0)).toBe('éa');
  });

  it.each([
    ['文件过短', Buffer.alloc(10)],
    ['magic 不符', Buffer.concat([Buffer.alloc(4), encodeWdbc([[1]]).subarray(4)])],
    ['recordSize 非 4 字节倍数', withBrokenRecordSize(encodeWdbc([[1, 2]]))],
  ])('当 %s 时应抛 WdbcFormatError', (_case, buffer) => {
    expect(() => parseWdbc(buffer)).toThrow(WdbcFormatError);
  });

  it('当文件长度与头部声明不符时应抛 WdbcFormatError', () => {
    expect(() => parseWdbc(SAMPLE.subarray(0, SAMPLE.length - 1))).toThrow(/长度不符/);
  });

  it('当行号或字段号越界时应抛 RangeError', () => {
    const table = parseWdbc(SAMPLE);
    expect(() => table.uint32(2, 0)).toThrow(RangeError);
    expect(() => table.uint32(-1, 0)).toThrow(RangeError);
    expect(() => table.uint32(0, 5)).toThrow(RangeError);
    expect(() => table.uint32(0, -1)).toThrow(RangeError);
  });
});
