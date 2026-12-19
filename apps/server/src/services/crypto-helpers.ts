import { createHash, timingSafeEqual } from 'node:crypto';

const BEARER_RE = /^Bearer\s+(\S+)$/;
const BEARER_RE_INSENSITIVE = /^Bearer\s+(\S+)$/i;

/** 令牌 / 密钥的统一摘要：SHA-256 小写十六进制（库中只存该形态，比对走 sha256HexMatches） */
export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** 恒定时间比对两段十六进制 SHA-256；长度不等（含库中哈希畸形）直接判否，不让 timingSafeEqual 抛错 */
export function sha256HexMatches(expectedHex: string, actualHex: string): boolean {
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = Buffer.from(actualHex, 'hex');
  if (expected.length === 0 || expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

/**
 * 从 Authorization 头取 Bearer 明文。RFC 7235 的 scheme 大小写不敏感，但服务流量导出沿用了大小写敏感的旧实现；
 * 两个调用方必须显式声明，以免顺带放宽鉴权。
 */
export function extractBearerToken(
  authorization: string | undefined,
  options: { readonly caseInsensitive: boolean },
): string | undefined {
  const pattern = options.caseInsensitive ? BEARER_RE_INSENSITIVE : BEARER_RE;
  return pattern.exec(authorization ?? '')?.[1];
}
