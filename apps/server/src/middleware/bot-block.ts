import type { NextFunction, Request, Response } from 'express';

import { AppError } from '../errors/app-error.js';
import { getSystemConfig } from '../services/system-config.service.js';
import { disguisedBrowserEvidence } from '../services/traffic.service.js';

/**
 * 拒绝「UA 自称浏览器但请求头不自洽」的伪装爬虫（403）：这类采集脚本轮换 IP 绕过 IP 限流，
 * 放行会把 SCF 扩容到派生库连接槽耗尽。诚实爬虫 UA（Googlebot 等）不在此列，仍按 robots.txt 口径放行。
 * 运行期开关 `block_disguised_bots`（默认 true，≤30s 热生效）；挂在 trafficTracker 之后，被拒请求仍按 bot 计入统计。
 * 先判请求头再读配置：伪装流量在冷实例降级期间不额外触发读库重试。
 * 403 体附带命中的规则与函数侧观测到的请求头值，便于对照客户端排查误拦（接入网关可能改写请求头）。
 */
export async function blockDisguisedBots(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const evidence = disguisedBrowserEvidence(req.headers['user-agent'], req.headers);
  if (evidence.reasons.length === 0) {
    next();
    return;
  }
  const { blockDisguisedBots: enabled } = await getSystemConfig();
  if (!enabled) {
    next();
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  next(
    new AppError(
      'FORBIDDEN',
      403,
      '伪装浏览器的自动化客户端已被拒绝（请求头与 UA 不一致）',
      evidence,
    ),
  );
}
