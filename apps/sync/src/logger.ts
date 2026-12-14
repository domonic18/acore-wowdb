import pino from 'pino';

import { env } from './config/env.js';

/** 日志统一走 stderr，便于 CLI 把结构化结果输出到 stdout；级别由 LOG_LEVEL 控制 */
export const logger = pino({ level: env.LOG_LEVEL }, pino.destination(2));
