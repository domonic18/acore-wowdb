import { isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';

import { AppError } from '../errors/app-error.js';
import { sha256Hex, sha256HexMatches } from '../services/crypto-helpers.js';
import { peekSystemConfig } from '../services/system-config.service.js';

/** CDN 回源请求头里注入的令牌头名（EdgeOne「修改 HTTP 回源请求头」配同名头，取值 = 令牌明文） */
export const EDGE_ORIGIN_TOKEN_HEADER = 'x-edge-origin-token';
/** EdgeOne「存储客户端请求 IP 的头部」规则写入的头（set 语义，客户端自带的同名头在回源时被覆盖） */
export const EDGE_CLIENT_IP_HEADER = 'eo-client-ip';

export function matchesEdgeOriginToken(req: Request): boolean {
  const { edgeOriginTokenHash } = peekSystemConfig();
  if (edgeOriginTokenHash === '') {
    return false;
  }
  const presented = req.headers[EDGE_ORIGIN_TOKEN_HEADER];
  const token = typeof presented === 'string' ? presented.trim() : '';
  return token !== '' && sha256HexMatches(edgeOriginTokenHash, sha256Hex(token));
}

/**
 * 令牌匹配 = 请求确经 CDN 回源，此时 EO-Client-IP 才可信：`trust proxy: true` 取 XFF 最左，
 * 而 CDN 会把客户端自带的 XFF 原样透传（最左可伪造），直打函数域名的请求又拿不到合法令牌。
 * 必须挂在 trafficTracker 之前（UV 采样 req.ip）；限流与 MCP 审计同源受益。
 * 配置快照由前置 cors 中间件（await getSystemConfig）预热，peek 在冷实例降级期回落空值即不覆盖。
 */
export function trustEdgeClientIp(req: Request, _res: Response, next: NextFunction): void {
  const raw = req.headers[EDGE_CLIENT_IP_HEADER];
  const candidate = typeof raw === 'string' ? raw.trim() : '';
  if (candidate !== '' && isIP(candidate) !== 0 && matchesEdgeOriginToken(req)) {
    // Express 的 req.ip 是原型 getter，自有属性可遮蔽，下游一律经 req.ip 取值
    Object.defineProperty(req, 'ip', { value: candidate, configurable: true });
  }
  next();
}

/**
 * 只接受经 CDN 回源的请求：`edge_origin_token_hash` 非空时，除 /healthz 外的请求必须带与之匹配的
 * X-Edge-Origin-Token，否则 403——防止爬虫绕过 CDN 直打函数默认域名，让流量与费用重新落回云函数。
 * 哈希为空（默认）= 不校验；读 peekSystemConfig（快照由前置中间件预热），冷实例降级期回落空值即放行
 * （保护让位于可用性）。/healthz 豁免：容器 HEALTHCHECK 直连进程，不经 CDN。
 * 挂在 trafficTracker 之后，被拒请求仍计入统计，便于发现绕过 CDN 的尝试。
 */
export function requireEdgeOrigin(req: Request, res: Response, next: NextFunction): void {
  if (req.path === '/healthz') {
    next();
    return;
  }
  const { edgeOriginTokenHash } = peekSystemConfig();
  if (edgeOriginTokenHash === '' || matchesEdgeOriginToken(req)) {
    next();
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  next(new AppError('FORBIDDEN', 403, '仅接受经 CDN 回源的请求'));
}
