import { describe, expect, it } from 'vitest';

import { AppError } from '../errors/app-error.js';
import { createArgvParser } from './argv.js';

const parse = createArgvParser(['name', 'allowed-tools'], ['generate']);

describe('createArgvParser', () => {
  it('当无任何参数时应返回空命令与空集合', () => {
    expect(parse([])).toEqual({
      command: '',
      positionals: [],
      values: {},
      json: false,
      help: false,
      flags: new Set(),
    });
  });

  it('当传入前导 -- 分隔符时应忽略并照常解析', () => {
    const parsed = parse(['--', 'list', '--json']);
    expect(parsed.command).toBe('list');
    expect(parsed.json).toBe(true);
  });

  it('当传入位置参数与 -h 时应拆出命令、其余位置参数并识别短帮助开关', () => {
    const parsed = parse(['rotate', '12', '-h']);
    expect(parsed.command).toBe('rotate');
    expect(parsed.positionals).toEqual(['12']);
    expect(parsed.help).toBe(true);
  });

  it('当传入 --key value 与 --key=value 混合时应收集取值并把自有开关收入 flags', () => {
    const parsed = parse(['--name', 'ci-bot', '--allowed-tools=a,b', '--json', '--generate']);
    expect(parsed.values).toEqual({ name: 'ci-bot', 'allowed-tools': 'a,b' });
    expect(parsed.json).toBe(true);
    expect(parsed.help).toBe(false);
    expect([...parsed.flags]).toEqual(['generate']);
  });

  it('当 --key= 取值为空时应保留空串', () => {
    expect(parse(['--name=']).values.name).toBe('');
  });

  it('当取值缺失或下一个 token 以 -- 开头时应抛 BAD_REQUEST', () => {
    expect(() => parse(['--name'])).toThrowError(/缺少取值/);
    expect(() => parse(['--name', '--json'])).toThrowError(
      expect.objectContaining({ code: 'BAD_REQUEST' }),
    );
  });

  it('当参数未在取值 / 布尔清单登记时应抛未知参数', () => {
    expect(() => parse(['--unknown', 'x'])).toThrowError(/未知参数/);
    expect(() => createArgvParser(['name'])(['--generate'])).toThrowError(AppError);
  });
});
