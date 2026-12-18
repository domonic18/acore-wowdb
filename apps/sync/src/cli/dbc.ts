import { env, resolveDataDir } from '../config/env.js';
import { checkDbcDir, summarizeDbcCheck } from '../extractors/dbc/dbc-check.js';
import { extractDbcFromClient, type DbcExtractStatus } from '../extractors/dbc/dbc-extract.js';
import { DBC_LAYOUTS } from '../extractors/dbc/layouts.js';
import { logger } from '../logger.js';

/** `dbc` 子命令的参数：`--overwrite` 开关 + 若干取值参数（`--dir` / `--client` / `--out`） */
function parseDbcOptions(
  args: readonly string[],
  valueFlags: readonly string[],
): { readonly values: Record<string, string>; readonly overwrite: boolean } {
  const values: Record<string, string> = {};
  let overwrite = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const value = args[i + 1];
    if (arg === '--overwrite') {
      overwrite = true;
    } else if (arg !== undefined && valueFlags.includes(arg)) {
      if (!value || value.startsWith('--')) throw new Error(`${arg} 缺少取值`);
      values[arg.slice(2)] = value;
      i++;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return { values, overwrite };
}

const DBC_STATUS_SYMBOL: Readonly<
  Record<DbcExtractStatus | 'ok' | 'invalid' | 'mismatch', string>
> = {
  ok: '✔',
  extracted: '✔',
  skipped: '→',
  missing: '✘',
  invalid: '✘',
  mismatch: '✘',
  unsupported: '✘',
};

/** `dbc list / check / extract`：零数据库、零网络，只读 DBC_DIR / MPQ_DIR（可被参数覆盖） */
export async function runDbcCommand(args: readonly string[]): Promise<void> {
  const sub = args[0];
  if (sub === 'list') {
    parseDbcOptions(args.slice(1), []);
    console.log(
      `DBC_DIR=${env.DBC_DIR}（客户端 3.3.5.12340，locstring 按本服展开版逐 locale 字段声明）\n`,
    );
    console.log(`${'name'.padEnd(30)}${'fieldCount'.padStart(10)}${'recordSize'.padStart(12)}`);
    for (const layout of DBC_LAYOUTS) {
      console.log(
        `${layout.name.padEnd(30)}${String(layout.fieldCount).padStart(10)}${String(layout.recordSize).padStart(12)}`,
      );
    }
    return;
  }
  if (sub === 'check') {
    const { values } = parseDbcOptions(args.slice(1), ['--dir']);
    const dir = resolveDataDir(values.dir ?? env.DBC_DIR);
    const reports = await checkDbcDir(dir);
    for (const report of reports) {
      const detail =
        report.status === 'ok'
          ? `records=${report.recordCount} fp=${report.fingerprint}`
          : report.detail;
      console.log(
        `${DBC_STATUS_SYMBOL[report.status]} ${report.name.padEnd(28)}${report.status.padEnd(12)}${detail}`,
      );
    }
    const summary = summarizeDbcCheck(dir, reports);
    console.log(
      JSON.stringify(
        { ok: summary.passed === summary.total, command: 'dbc check', ...summary },
        null,
        2,
      ),
    );
    if (summary.passed !== summary.total) process.exitCode = 1;
    return;
  }
  if (sub === 'extract') {
    const { values, overwrite } = parseDbcOptions(args.slice(1), ['--client', '--out']);
    const mpqDir = resolveDataDir(values.client ?? env.MPQ_DIR);
    const outDir = resolveDataDir(values.out ?? env.DBC_DIR);
    const result = await extractDbcFromClient({
      mpqDir,
      outDir,
      overwrite,
      log: (message) => logger.info(message),
    });
    for (const entry of result.entries) {
      console.log(
        `${DBC_STATUS_SYMBOL[entry.status]} ${entry.name.padEnd(28)}${entry.status.padEnd(12)}${entry.detail}`,
      );
    }
    console.log(
      JSON.stringify(
        {
          ok: result.missing + result.unsupported === 0,
          command: 'dbc extract',
          mpqDir,
          outDir,
          archives: result.archives.length,
          listfileAvailable: result.listfileAvailable,
          extracted: result.extracted,
          skipped: result.skipped,
          missing: result.missing,
          unsupported: result.unsupported,
        },
        null,
        2,
      ),
    );
    if (!result.listfileAvailable) {
      logger.warn(
        '所有归档的 (listfile) 都不可读，读不出的文件一律按 missing 计，无法区分加密 / 压缩不支持',
      );
    }
    if (result.missing + result.unsupported > 0) process.exitCode = 1;
    return;
  }
  throw new Error(`dbc 只支持 list / check / extract 子命令（收到：${args.join(' ') || '空'}）`);
}
