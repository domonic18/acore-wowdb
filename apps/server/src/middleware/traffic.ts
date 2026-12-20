import type { NextFunction, Request, Response } from 'express';

import { getSystemConfig } from '../services/system-config.service.js';
import {
  classifyRequest,
  isBotRequest,
  normalizeIp,
  recordTraffic,
} from '../services/traffic.service.js';

/**
 * 全站请求计数：挂在 MCP 路由与静态托管之前，响应结束后按 (kind, route, 状态类, bot) 记小时桶与日 UV。
 * 探活与内部导出端点不计；traffic_track_enabled=false 时整体旁路（运行期配置，≤30s 热生效）。
 */
export async function trafficTracker(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const { trafficTrackEnabled } = await getSystemConfig();
  if (!trafficTrackEnabled) {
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
    bot: isBotRequest(userAgent, req.headers),
    ip: normalizeIp(req.ip ?? req.socket.remoteAddress ?? 'unknown'),
  };
  res.on('finish', () => {
    void recordTraffic({ ...sample, status: res.statusCode, at: new Date() });
  });
  next();
}
