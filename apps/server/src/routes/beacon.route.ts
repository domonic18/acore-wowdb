import { Router, type IRouter } from 'express';
import { z } from 'zod';

import { createIpRateLimiter } from '../middleware/rate-limit.js';
import { getSystemConfig } from '../services/system-config.service.js';
import { recordBusinessEvent } from '../services/traffic-business.service.js';
import { isBotRequest, normalizeIp } from '../services/traffic.service.js';

/** 每 IP 每分钟 beacon 上报上限（真实浏览一次页面 / 搜索各 1 次）；IP 维度 Redis 固定窗口，fail-open */
const BEACON_IP_RPM = 120;

const beaconBodySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('page'), path: z.string().min(1).max(512) }),
  z.object({ type: z.literal('search'), q: z.string().min(1).max(200), empty: z.boolean() }),
]);

/**
 * 客户端业务统计 beacon：POST /api/v1/beacon（204 无响应体，no-store）。
 * 与技术统计（trafficTracker）分离：classifyRequest 对此路径返回 null 不记技术桶；
 * 爬虫（UA 词表 / 伪装浏览器 / 空 UA）静默丢弃；traffic_track_enabled=false 时同样不写；
 * 路径 / 搜索词的归一化与基数上限在 traffic-business.service。
 */
export const beaconRouter: IRouter = Router();

beaconRouter.post(
  '/beacon',
  createIpRateLimiter({ domain: 'beacon', rpm: BEACON_IP_RPM }),
  async (req, res) => {
    const body = beaconBodySchema.parse(req.body);
    const { trafficTrackEnabled } = await getSystemConfig();
    if (trafficTrackEnabled && !isBotRequest(req.headers['user-agent'], req.headers)) {
      const at = new Date();
      const ip = normalizeIp(req.ip ?? req.socket.remoteAddress ?? 'unknown');
      await recordBusinessEvent(
        body.type === 'page'
          ? { type: 'page', path: body.path, at, ip }
          : { type: 'search', term: body.q, empty: body.empty, at, ip },
      );
    }
    res.status(204).set('Cache-Control', 'no-store').end();
  },
);
