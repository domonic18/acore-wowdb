import { runAssetsCommand } from './cli/assets.js';
import { runDbcCommand } from './cli/dbc.js';
import { runFullCommand } from './cli/full.js';
import { printUnknownCommand, printUsage } from './cli/usage.js';
import { runVerifyCommand } from './cli/verify.js';
import { env, pgConn } from './config/env.js';
import { createWowDb } from './loaders/target-db.js';
import { logger } from './logger.js';
import { runMigrate } from './pipelines/migrate.js';

const rawArgv = process.argv.slice(2);
const strippedArgv = rawArgv[0] === '--' ? rawArgv.slice(1) : rawArgv;
const argv = strippedArgv.filter((arg) => arg !== 'sync');
const command = argv[0] ?? 'help';

async function cmdMigrate(): Promise<void> {
  const wowDb = createWowDb(pgConn);
  try {
    await runMigrate(wowDb, logger, { runtimeRole: env.WOWDB_RUNTIME_ROLE });
  } finally {
    await wowDb.close();
  }
}

async function main(): Promise<void> {
  const args = argv.slice(1);
  switch (command) {
    case 'migrate':
      await cmdMigrate();
      break;
    case 'full':
      await runFullCommand(args);
      break;
    case 'verify':
      await runVerifyCommand(args);
      break;
    case 'dbc':
      await runDbcCommand(args);
      break;
    case 'assets':
      await runAssetsCommand(args);
      break;
    case 'help':
    case '--help':
    case '-h':
      printUsage();
      break;
    default:
      printUnknownCommand(command);
      process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  logger.error({ err: error }, 'wowdb-sync 执行失败');
  process.exitCode = 1;
});
