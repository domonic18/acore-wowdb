import type { NextFunction, Request, Response } from 'express';

import { env } from '../config/env.js';
import {
  classifyRequest,
  isBotUserAgent,
  normalizeIp,
  recordTraffic,
} from '../services/traffic.service.js';

/**
 * 全站请求计数：挂在 MCP 路由与静态托管之前，响应结束后按 (kind, route, 状态类, bot) 记小时桶与日 UV。
 * 探活与内部导出端点不计；TRAFFIC_TRACK_ENABLED=false 时整体旁路。
 */
export function trafficTracker(req: Request, res: Response, next: NextFunction): void {
  if (!env.TRAFFIC_TRACK_ENABLED) {
    next();
    return;
  }
  const classified = classifyRequest(req.path);
  if (classified === null) {
    next();
    return;
  }
  const userAgent = req.headers['user-agent'];
  const sample = {
    kind: classified.kind,
    route: classified.route,
    bot: isBotUserAgent(userAgent),
    ip: normalizeIp(req.ip ?? req.socket.remoteAddress ?? 'unknown'),
  };
  res.on('finish', () => {
    void recordTraffic({ ...sample, status: res.statusCode, at: new Date() });
  });
  next();
}
