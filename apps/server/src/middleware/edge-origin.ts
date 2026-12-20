import type { NextFunction, Request, Response } from 'express';

import { AppError } from '../errors/app-error.js';
import { sha256Hex, sha256HexMatches } from '../services/crypto-helpers.js';
import { peekSystemConfig } from '../services/system-config.service.js';

/** CDN 回源请求头里注入的令牌头名（EdgeOne「修改 HTTP 回源请求头」配同名头，取值 = 令牌明文） */
export const EDGE_ORIGIN_TOKEN_HEADER = 'x-edge-origin-token';

/**
 * 只接受经 CDN 回源的请求：`edge_origin_token_hash` 非空时，除 /healthz 外的请求必须带与之匹配的
 * X-Edge-Origin-Token，否则 403——防止爬虫绕过 CDN 直打函数默认域名，让流量与费用重新落回云函数。
 * 哈希为空（默认）= 不校验；读 peekSystemConfig（快照由前置 trafficTracker 预热），冷实例降级期回落空值即放行
 * （保护让位于可用性）。/healthz 豁免：容器 HEALTHCHECK 直连进程，不经 CDN。
 * 挂在 trafficTracker 之后，被拒请求仍计入统计，便于发现绕过 CDN 的尝试。
 */
export function requireEdgeOrigin(req: Request, res: Response, next: NextFunction): void {
  if (req.path === '/healthz') {
    next();
    return;
  }
  const { edgeOriginTokenHash } = peekSystemConfig();
  if (edgeOriginTokenHash === '') {
    next();
    return;
  }
  const presented = req.headers[EDGE_ORIGIN_TOKEN_HEADER];
  const token = typeof presented === 'string' ? presented.trim() : '';
  if (token !== '' && sha256HexMatches(edgeOriginTokenHash, sha256Hex(token))) {
    next();
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  next(new AppError('FORBIDDEN', 403, '仅接受经 CDN 回源的请求'));
}
