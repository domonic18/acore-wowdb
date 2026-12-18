import { AppError } from '../errors/app-error.js';

export interface ParsedArgv {
  readonly command: string;
  readonly positionals: readonly string[];
  readonly values: Readonly<Record<string, string>>;
  readonly json: boolean;
  readonly help: boolean;
  /** 内置开关（json / help / h）之外、命令自有的布尔开关中出现过的集合 */
  readonly flags: ReadonlySet<string>;
}

/**
 * 按 `--key value` / `--key=value` / `-h` 解析 CLI 参数：首个位置参数是命令，其余进 positionals。
 * json / help / h 内置；valueFlags 必须带取值，booleanFlags 不带取值，其它参数一律报错。
 */
export function createArgvParser(
  valueFlags: readonly string[],
  booleanFlags: readonly string[] = [],
): (argv: readonly string[]) => ParsedArgv {
  const valueKeys = new Set(valueFlags);
  const booleanKeys = new Set(['json', 'help', 'h', ...booleanFlags]);

  return (argv) => {
    // pnpm / make 转发参数时常带一个前导 `--`，直接忽略以兼容两种调用形式
    const args = argv[0] === '--' ? argv.slice(1) : argv;
    const positionals: string[] = [];
    const values: Record<string, string> = {};
    const flags = new Set<string>();
    let json = false;
    let help = false;

    for (let i = 0; i < args.length; i += 1) {
      const token = args[i];
      if (token === undefined) continue;
      if (!token.startsWith('-') || token === '-') {
        positionals.push(token);
        continue;
      }
      const normalized = token.startsWith('--') ? token.slice(2) : token.slice(1);
      const eqIndex = normalized.indexOf('=');
      const key = eqIndex >= 0 ? normalized.slice(0, eqIndex) : normalized;
      const inlineValue = eqIndex >= 0 ? normalized.slice(eqIndex + 1) : undefined;

      if (booleanKeys.has(key)) {
        if (key === 'json') json = true;
        else if (key === 'help' || key === 'h') help = true;
        else flags.add(key);
        continue;
      }
      if (!valueKeys.has(key)) {
        throw AppError.badRequest(`未知参数：${token}`);
      }
      const value = inlineValue ?? args[i + 1];
      if (value === undefined || (inlineValue === undefined && value.startsWith('--'))) {
        throw AppError.badRequest(`参数 --${key} 缺少取值`);
      }
      if (inlineValue === undefined) i += 1;
      values[key] = value;
    }

    const [command = '', ...rest] = positionals;
    return { command, positionals: rest, values, json, help, flags };
  };
}
