import { Redis } from 'ioredis';

import { env } from '../config/env.js';
import { FileDbcSource } from '../extractors/dbc/dbc-source.js';
import { SPELL_LAYOUT } from '../extractors/dbc/layouts.js';
import { createWorldDb } from '../extractors/world-db.js';
import type { TargetEnv } from '../loaders/sync-runs.js';
import { parseTarget, resolveRedisKeyPrefix } from '../loaders/target.js';
import { createWowDb } from '../loaders/target-db.js';
import { runVerify, type VerifyRedis } from '../loaders/verify.js';
import { worldDbConfig, wowDbConfig } from './context.js';

/** verify 只接受 --target，避免静默吞掉 --entities / --limit 造成「校验了别的东西」的错觉 */
function parseTargetOnly(args: readonly string[]): TargetEnv | undefined {
  let target: TargetEnv | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== '--target') throw new Error(`未知参数：${args[i]}`);
    target = parseTarget(args[i + 1]);
    i++;
  }
  return target;
}

export async function runVerifyCommand(args: readonly string[]): Promise<void> {
  const target = parseTargetOnly(args);
  const redisKeyPrefix = resolveRedisKeyPrefix(target, env.REDIS_KEY_PREFIX);
  const worldDb = createWorldDb(worldDbConfig);
  const wowDb = createWowDb(wowDbConfig);
  try {
    const spellDbc = await new FileDbcSource(env.DBC_DIR).open(SPELL_LAYOUT);
    const redisUrl = env.REDIS_URL;
    const redis: VerifyRedis | undefined = redisUrl
      ? {
          prefix: redisKeyPrefix,
          get: async (key) => {
            const client = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
            try {
              await client.connect();
              return await client.get(key);
            } finally {
              client.disconnect();
            }
          },
        }
      : undefined;
    const checks = await runVerify(wowDb, worldDb, spellDbc.table.rowCount, redis);
    for (const check of checks) {
      console.log(`${check.ok ? '✔' : '✘'} ${check.name} — ${check.detail}`);
    }
    const failed = checks.filter((check) => !check.ok);
    console.log(
      JSON.stringify({
        ok: failed.length === 0,
        passed: checks.length - failed.length,
        failed: failed.length,
      }),
    );
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    await worldDb.close();
    await wowDb.close();
  }
}
