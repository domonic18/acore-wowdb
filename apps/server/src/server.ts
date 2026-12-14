import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeDb } from './db/kysely.js';
import { closeRedis } from './db/redis.js';
import { logger } from './middleware/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const app = createApp();
const server = app.listen(env.PORT, env.HOST, () => {
  logger.info(
    { host: env.HOST, port: env.PORT, appEnv: env.APP_ENV, version: env.APP_VERSION },
    'acore-wowdb server 已启动',
  );
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info({ signal }, '收到退出信号，开始排空请求');
  const forceExit = setTimeout(() => {
    logger.error('排空超时，强制退出');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  server.close(async () => {
    try {
      await closeDb();
      await closeRedis();
      logger.info('优雅退出完成');
      process.exit(0);
    } catch (error) {
      logger.error({ err: error }, '关闭连接池失败');
      process.exit(1);
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
