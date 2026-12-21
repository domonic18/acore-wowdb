import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';

import { assetOrigin } from './config/env.js';
import { apiCacheControl } from './middleware/api-cache.js';
import { blockDisguisedBots } from './middleware/bot-block.js';
import { edgeCompression } from './middleware/edge-compression.js';
import { requireEdgeOrigin, trustEdgeClientIp } from './middleware/edge-origin.js';
import { errorHandler } from './middleware/error-handler.js';
import { httpLogger } from './middleware/logger.js';
import { requestId } from './middleware/request-id.js';
import { trafficTracker } from './middleware/traffic.js';
import { apiRouter } from './routes/api.route.js';
import { compatRouter } from './routes/compat.route.js';
import { healthzRouter } from './routes/healthz.route.js';
import { robotsRouter } from './routes/robots.route.js';
import { internalTrafficRouter } from './routes/internal-traffic.route.js';
import { mcpRouter } from './routes/mcp.route.js';
import { getSystemConfig } from './services/system-config.service.js';

export interface CreateAppOptions {
  /** 静态 SPA 目录覆写（生产容器默认 ./dist/public，测试可按需指定） */
  readonly publicDir?: string | null;
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));

function resolveDefaultPublicDir(): string | null {
  const candidates = [
    path.resolve(currentDir, 'public'),
    path.resolve(currentDir, '../dist/public'),
  ];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

const ASSETS_CACHE_CONTROL = 'public, max-age=31536000, immutable';
/** 未哈希的静态文件（favicon / embed/power.js）只能短缓存，变更后靠 ETag 重新验证 */
const STATIC_CACHE_CONTROL = 'public, max-age=3600';

/** Vite 产物 assets/* 文件名带内容哈希，浏览器与 CDN 可长缓存；CDN 节点 TTL 由边缘规则覆盖，这里是浏览器与回源侧口径 */
export function staticCacheControl(relativePath: string): string {
  return relativePath.startsWith(`assets${path.sep}`) ? ASSETS_CACHE_CONTROL : STATIC_CACHE_CONTROL;
}

/** Express 组装工厂：只装配不监听，供集成测试零端口冲突复用 */
export function createApp(options?: CreateAppOptions): Express {
  const app = express();
  app.disable('x-powered-by');
  // SCF / API 网关反向代理后需按 X-Forwarded-For 取真实客户端 IP（限流与审计依赖）
  app.set('trust proxy', true);

  app.use(requestId);
  app.use(httpLogger);
  app.use(
    helmet({
      // 兼容同生态站点的 ?embed=1 iframe 嵌入协议
      frameguard: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', ...(assetOrigin ? [assetOrigin] : [])],
          connectSrc: ["'self'", ...(assetOrigin ? [assetOrigin] : [])],
          frameAncestors: ['*'],
          // 允许内网/本地 HTTP 反代验证，避免强制升级为 HTTPS 导致静态资源加载失败
          upgradeInsecureRequests: null,
        },
      },
    }),
  );
  // CORS 允许列表取自运行期配置（wowdb_sys_config，≤30s 热生效），避免启动时固化
  app.use(
    cors((_req, callback) => {
      void getSystemConfig()
        .then((config) => {
          const allowed = config.corsAllowedOrigins;
          callback(null, { origin: allowed.length > 0 ? [...allowed] : false });
        })
        .catch(() => callback(null, { origin: false }));
    }),
  );
  // 令牌校验通过的请求（确经 CDN）用 EO-Client-IP 覆盖 req.ip，必须先于 trafficTracker 的 UV 采样
  app.use(trustEdgeClientIp);
  // 流量计数必须先于一切业务路由（含 MCP），才能覆盖 API / 静态 / SPA 全部出口
  app.use(trafficTracker);
  // CDN 回源令牌校验（默认关闭）：开启后绕过 CDN 直打函数域名的请求一律 403，仍先计入统计
  app.use(requireEdgeOrigin);
  // 伪装浏览器爬虫在计数之后拒绝（403 仍计入 bot 统计），且必须先于 MCP 与全部业务路由
  app.use(blockDisguisedBots);
  // MCP 端点自带 64 KiB 原始体解析与五重安全闸门（含分域 IP 限流），必须挂在全局 express.json 之前
  app.use('/api', mcpRouter);
  app.use(express.json({ limit: '64kb' }));

  app.use(healthzRouter);
  // /api/v1 经 CDN 回源的响应无条件 gzip（函数网关把 Accept-Encoding 改写成 identity，标准协商永远不压缩）；
  // 静态文件不在此列——EO 智能压缩已对它们生效（br / gzip）且回源几乎全 HIT
  app.use('/api/v1', edgeCompression);
  // /api/v1 的 200 响应在 EdgeOne 节点缓存（数据只在 sync 切表时变化，切表后 make edge-purge）
  app.use('/api/v1', apiCacheControl);
  app.use('/api/v1', apiRouter);
  // 服务流量导出（契约 v1）：令牌未配置时 next() 落到下方 /api JSON 404，等价于功能关闭
  app.use('/api/internal', internalTrafficRouter);

  // 未命中的 API 路径始终返回 JSON 404，绝不回落到 SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: '资源不存在' } });
  });

  // robots.txt 与 AoWoW 兼容链接（/?item= 等）先于静态 SPA 与 SPA fallback 命中
  app.use(robotsRouter);
  app.use(compatRouter);

  const publicDir =
    options?.publicDir !== undefined ? options.publicDir : resolveDefaultPublicDir();
  if (publicDir && existsSync(path.join(publicDir, 'index.html'))) {
    app.use(
      '/embed',
      cors({ origin: '*', methods: ['GET', 'OPTIONS'], credentials: false }),
      (_req, res, next) => {
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        next();
      },
    );
    app.use(
      express.static(publicDir, {
        index: false,
        setHeaders: (res, filePath) => {
          res.setHeader('Cache-Control', staticCacheControl(path.relative(publicDir, filePath)));
        },
      }),
    );
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      res.sendFile(path.join(publicDir, 'index.html'));
    });
  }

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: '资源不存在' } });
  });
  app.use(errorHandler);

  return app;
}
