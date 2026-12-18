import { describe, expect, it } from 'vitest';

import { parsePgUrl } from './pg-url.js';

describe('parsePgUrl', () => {
  it.each([
    {
      when: '带端口与密码时',
      url: 'postgresql://wowdb_dev:secret@127.0.0.1:15432/acore_wowdb',
      expected: {
        host: '127.0.0.1',
        port: 15432,
        user: 'wowdb_dev',
        password: 'secret',
        database: 'acore_wowdb',
      },
    },
    {
      when: '省略端口时',
      url: 'postgres://wowdb_dev:secret@db.internal/acore_wowdb',
      expected: {
        host: 'db.internal',
        port: 5432,
        user: 'wowdb_dev',
        password: 'secret',
        database: 'acore_wowdb',
      },
    },
    {
      when: '用户 / 密码 / 库名含百分号编码的特殊字符时',
      url: 'postgresql://u%40x:p%3A%40ss@host.example/db%20name',
      expected: {
        host: 'host.example',
        port: 5432,
        user: 'u@x',
        password: 'p:@ss',
        database: 'db name',
      },
    },
    {
      when: '省略用户与密码时',
      url: 'postgresql://127.0.0.1/acore_wowdb',
      expected: { host: '127.0.0.1', port: 5432, user: '', password: '', database: 'acore_wowdb' },
    },
    {
      when: '主机为 IPv6 地址时',
      url: 'postgresql://u:p@[::1]:5433/acm',
      expected: { host: '::1', port: 5433, user: 'u', password: 'p', database: 'acm' },
    },
    {
      when: '带查询参数时',
      url: 'postgresql://u:p@h:5432/db?sslmode=disable',
      expected: { host: 'h', port: 5432, user: 'u', password: 'p', database: 'db' },
    },
  ])('当 $when 时应解析出连接参数', ({ url, expected }) => {
    expect(parsePgUrl(url)).toEqual(expected);
  });

  it.each([
    { when: '协议是 mysql 时', url: 'mysql://u:p@h/db' },
    { when: '协议缺失时', url: 'u:p@h/db' },
    { when: '不是 URL 时', url: 'not a url' },
    { when: '缺少库名时', url: 'postgresql://u:p@h' },
    { when: '库名只有斜杠时', url: 'postgresql://u:p@h/' },
    { when: '缺少主机时', url: 'postgresql://u:p@/db' },
    { when: '端口越界时', url: 'postgresql://u:p@h:70000/db' },
    { when: '库名含非法百分号编码时', url: 'postgresql://u:p@h/db%zz' },
  ])('当 $when 时应返回 null', ({ url }) => {
    expect(parsePgUrl(url)).toBeNull();
  });
});
