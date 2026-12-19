import { pathToFileURL } from 'node:url';

import { AppError } from '../errors/app-error.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { classifyError, printTable, runCliEntry, writeJson, type CliIo } from './io.js';

function makeIo(): CliIo & { readonly out: string[] } {
  const out: string[] = [];
  return { out, stdout: (text) => out.push(text), stderr: (text) => out.push(text) };
}

describe('printTable', () => {
  it('当各行单元格长短不一时应按列最大宽度对齐并以下划线分隔表头', () => {
    expect(
      printTable(
        ['ID', '名称'],
        [
          ['7', 'ci-bot'],
          ['123', 'x'],
        ],
      ),
    ).toBe(['ID   名称    ', '---  ------', '7    ci-bot', '123  x     '].join('\n'));
  });
});

describe('classifyError', () => {
  it.each([
    ['AppError', AppError.notFound('令牌 9 不存在'), 'NOT_FOUND: 令牌 9 不存在'],
    ['Error', new Error('boom'), 'boom'],
    ['其它值', 42, '42'],
  ])('当传入%s时应格式化为单行可读文本', (_case, error, expected) => {
    expect(classifyError(error)).toBe(expected);
  });
});

describe('writeJson', () => {
  it('当输出 JSON 时应两空格缩进并以换行结尾', () => {
    const io = makeIo();
    writeJson(io, { a: 1 });
    expect(io.out).toEqual(['{\n  "a": 1\n}\n']);
  });
});

describe('runCliEntry', () => {
  const FAKE_ENTRY = '/tmp/fake-cli-entry.mjs';
  const originalArgv1 = process.argv[1] ?? '';
  const originalExitCode = process.exitCode;

  afterEach(() => {
    process.argv[1] = originalArgv1;
    process.exitCode = originalExitCode;
    vi.restoreAllMocks();
  });

  it('当入口模块不是本文件时不应运行', async () => {
    const run = vi.fn();
    await runCliEntry(pathToFileURL('/definitely/not/entry.mjs').href, run);
    expect(run).not.toHaveBeenCalled();
  });

  it('当入口模块是本文件时应运行并保留命令设置的退出码', async () => {
    process.argv[1] = FAKE_ENTRY;
    process.exitCode = 0;
    const run = vi.fn(async () => {
      process.exitCode = 3;
    });

    await runCliEntry(pathToFileURL(FAKE_ENTRY).href, run);

    expect(run).toHaveBeenCalledTimes(1);
    expect(process.exitCode).toBe(3);
  });

  it('当运行抛错时应写 stderr 并以 1 退出', async () => {
    process.argv[1] = FAKE_ENTRY;
    process.exitCode = 0;
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);

    await runCliEntry(pathToFileURL(FAKE_ENTRY).href, async () => {
      throw new Error('boom');
    });

    expect(stderr).toHaveBeenCalledWith('错误：boom\n');
    expect(process.exitCode).toBe(1);
  });
});
