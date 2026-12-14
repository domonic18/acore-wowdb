/**
 * WDBC 二进制表解析（3.3.5a 客户端）：20 字节头 + 定长记录区 + NUL 分隔字符串块。
 * 仅支持 3.3.5a 的「每字段定长 4 字节」布局；字段语义由调用方通过 layouts.ts 声明。
 */
const WDBC_MAGIC = 0x43424457; // 小端 'WDBC'
const WDBC_HEADER_SIZE = 20;
const WDBC_FIELD_SIZE = 4;

export class WdbcFormatError extends Error {
  override readonly name = 'WdbcFormatError';
}

export interface WdbcHeader {
  recordCount: number;
  fieldCount: number;
  recordSize: number;
  stringBlockSize: number;
}

export interface WdbcTable {
  readonly header: WdbcHeader;
  readonly rowCount: number;
  uint32(row: number, field: number): number;
  int32(row: number, field: number): number;
  float(row: number, field: number): number;
  /** 字符串块偏移 0 视为空串；UTF-8 解码失败时回退 latin-1 */
  string(row: number, field: number): string;
}

export function parseWdbc(buffer: Buffer): WdbcTable {
  if (buffer.length < WDBC_HEADER_SIZE) {
    throw new WdbcFormatError(`WDBC 文件过短：${buffer.length} 字节`);
  }
  if (buffer.readUInt32LE(0) !== WDBC_MAGIC) {
    throw new WdbcFormatError('不是 WDBC 文件（magic 不符）');
  }

  const header: WdbcHeader = {
    recordCount: buffer.readUInt32LE(4),
    fieldCount: buffer.readUInt32LE(8),
    recordSize: buffer.readUInt32LE(12),
    stringBlockSize: buffer.readUInt32LE(16),
  };
  if (header.recordSize !== header.fieldCount * WDBC_FIELD_SIZE) {
    throw new WdbcFormatError(
      `仅支持 3.3.5a 定长 4 字节字段：recordSize=${header.recordSize}，fieldCount=${header.fieldCount}`,
    );
  }
  const expectedLength =
    WDBC_HEADER_SIZE + header.recordCount * header.recordSize + header.stringBlockSize;
  if (buffer.length !== expectedLength) {
    throw new WdbcFormatError(`WDBC 长度不符：期望 ${expectedLength}，实际 ${buffer.length}`);
  }

  const recordBase = WDBC_HEADER_SIZE;
  const stringBase = WDBC_HEADER_SIZE + header.recordCount * header.recordSize;

  const cellOffset = (row: number, field: number): number => {
    if (row < 0 || row >= header.recordCount) {
      throw new RangeError(`WDBC 行号越界：${row} / ${header.recordCount}`);
    }
    if (field < 0 || field >= header.fieldCount) {
      throw new RangeError(`WDBC 字段号越界：${field} / ${header.fieldCount}`);
    }
    return recordBase + row * header.recordSize + field * WDBC_FIELD_SIZE;
  };

  return {
    header,
    rowCount: header.recordCount,
    uint32: (row, field) => buffer.readUInt32LE(cellOffset(row, field)),
    int32: (row, field) => buffer.readInt32LE(cellOffset(row, field)),
    float: (row, field) => buffer.readFloatLE(cellOffset(row, field)),
    string(row, field) {
      const offset = buffer.readUInt32LE(cellOffset(row, field));
      if (offset === 0 || offset >= header.stringBlockSize) {
        return '';
      }
      let end = offset;
      while (end < header.stringBlockSize && buffer[stringBase + end] !== 0) end++;
      const raw = buffer.subarray(stringBase + offset, stringBase + end);
      const utf8 = raw.toString('utf8');
      return utf8.includes('�') ? raw.toString('latin1') : utf8;
    },
  };
}
