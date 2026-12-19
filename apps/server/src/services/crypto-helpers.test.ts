import { describe, expect, it } from 'vitest';

import { extractBearerToken, sha256Hex, sha256HexMatches } from './crypto-helpers.js';

describe('sha256Hex', () => {
  it.each([
    ['空串', '', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['单块 abc', 'abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    [
      '双块 abc…nopq',
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    ],
  ])('当输入为%s时应产出 RFC 6234 的 SHA-256 向量', (_label, input, expected) => {
    expect(sha256Hex(input)).toBe(expected);
  });
});

describe('sha256HexMatches', () => {
  const hash = sha256Hex('test-traffic-token');

  it('当两段哈希相同时应返回 true', () => {
    expect(sha256HexMatches(hash, sha256Hex('test-traffic-token'))).toBe(true);
  });

  it.each([
    ['取值不同', sha256Hex('other-token')],
    ['实际值为空串', ''],
    ['实际值畸形', 'zz'],
  ])('当 %s 时应返回 false', (_label, actual) => {
    expect(sha256HexMatches(hash, actual)).toBe(false);
  });

  it('当库中哈希为空或畸形时应返回 false 而不是抛错', () => {
    expect(() => sha256HexMatches('', hash)).not.toThrow();
    expect(sha256HexMatches('', hash)).toBe(false);
    expect(sha256HexMatches('abc', hash)).toBe(false);
  });
});

describe('extractBearerToken', () => {
  it('当头为标准 Bearer 时应在两种大小写语义下都取出明文', () => {
    expect(extractBearerToken('Bearer abc', { caseInsensitive: true })).toBe('abc');
    expect(extractBearerToken('Bearer abc', { caseInsensitive: false })).toBe('abc');
  });

  it('当 scheme 为小写 bearer 时只有大小写不敏感模式应取出明文', () => {
    expect(extractBearerToken('bearer abc', { caseInsensitive: true })).toBe('abc');
    expect(extractBearerToken('bearer abc', { caseInsensitive: false })).toBeUndefined();
  });

  it('当 scheme 与明文之间为多个空白时应照常匹配', () => {
    expect(extractBearerToken('Bearer\t abc', { caseInsensitive: false })).toBe('abc');
  });

  it.each([
    ['缺失', undefined],
    ['空串', ''],
    ['Basic', 'Basic abc'],
    ['无明文', 'Bearer '],
    ['明文含空格', 'Bearer a b'],
    ['尾随空白', 'Bearer abc '],
  ])('当 %s 时应返回 undefined', (label, header) => {
    expect(extractBearerToken(header, { caseInsensitive: false }), label).toBeUndefined();
    expect(extractBearerToken(header, { caseInsensitive: true }), label).toBeUndefined();
  });
});
