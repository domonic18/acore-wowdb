export type WdbcCellInput =
  number | string | { readonly float: number } | { readonly int32: number };

const WDBC_MAGIC = 0x43424457;
const WDBC_HEADER_SIZE = 20;
const WDBC_FIELD_SIZE = 4;

/** 为单测与集成测试编码最小合法 WDBC 二进制缓冲区 */
export function encodeWdbc(
  rows: readonly (readonly WdbcCellInput[])[],
  explicitFieldCount?: number,
): Buffer {
  const fieldCount = explicitFieldCount ?? rows[0]?.length ?? 0;
  for (const [rowIdx, row] of rows.entries()) {
    if (row.length !== fieldCount) {
      throw new Error(`encodeWdbc 第 ${rowIdx} 行列数 ${row.length} 与期望 ${fieldCount} 不一致`);
    }
  }

  // 字符串块首字节固定 NUL，偏移 0 表示空串
  const stringChunks: Buffer[] = [Buffer.from([0])];
  const stringOffsets = new Map<string, number>();
  let stringSize = 1;

  const internString = (text: string): number => {
    if (text === '') return 0;
    const existing = stringOffsets.get(text);
    if (existing !== undefined) return existing;
    const offset = stringSize;
    const encoded = Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([0])]);
    stringChunks.push(encoded);
    stringOffsets.set(text, offset);
    stringSize += encoded.length;
    return offset;
  };

  const recordSize = fieldCount * WDBC_FIELD_SIZE;
  const recordsBuf = Buffer.alloc(rows.length * recordSize);

  for (const [rowIdx, row] of rows.entries()) {
    for (const [colIdx, cell] of row.entries()) {
      const pos = rowIdx * recordSize + colIdx * WDBC_FIELD_SIZE;
      if (typeof cell === 'string') {
        recordsBuf.writeUInt32LE(internString(cell), pos);
      } else if (typeof cell === 'number') {
        recordsBuf.writeUInt32LE(cell >>> 0, pos);
      } else if ('float' in cell) {
        recordsBuf.writeFloatLE(cell.float, pos);
      } else {
        recordsBuf.writeInt32LE(cell.int32, pos);
      }
    }
  }

  const stringBlock = Buffer.concat(stringChunks);
  const header = Buffer.alloc(WDBC_HEADER_SIZE);
  header.writeUInt32LE(WDBC_MAGIC, 0);
  header.writeUInt32LE(rows.length, 4);
  header.writeUInt32LE(fieldCount, 8);
  header.writeUInt32LE(recordSize, 12);
  header.writeUInt32LE(stringBlock.length, 16);

  return Buffer.concat([header, recordsBuf, stringBlock]);
}
