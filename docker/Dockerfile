# syntax=docker/dockerfile:1
# 腾讯云 SCF 生产单镜像：Stage 1 构建 web + embed 静态资源与 server 产物，
# Stage 2 仅保留最小生产依赖（不含 apps/sync、测试包与前端开发依赖），最终镜像 ≤ 180MB

# ============================================================
# Stage 1: 全量构建
# 钉定小版本（严禁 latest）；构建层使用构建机原生架构（Mac arm64 高速编译），产物为架构无关 JS
# ============================================================
FROM --platform=$BUILDPLATFORM node:22.22-alpine AS builder
WORKDIR /app

RUN corepack enable

ARG VITE_ASSET_BASE_URL=
ARG VITE_APP_VERSION=dev
ARG BUILD_SHA=unknown
ARG BUILD_TIME=unknown
ENV VITE_ASSET_BASE_URL=${VITE_ASSET_BASE_URL}
ENV VITE_APP_VERSION=${VITE_APP_VERSION}

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY packages/db/package.json packages/db/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/embed/package.json apps/embed/package.json
COPY apps/sync/package.json apps/sync/package.json
COPY e2e/package.json e2e/package.json

RUN pnpm install --frozen-lockfile

COPY packages ./packages
COPY apps ./apps

# apps/sync 源码不进镜像（.dockerignore），仅保留 package.json 满足 frozen-lockfile 校验
RUN pnpm --filter @acore-wowdb/shared \
    --filter @acore-wowdb/db \
    --filter @acore-wowdb/web \
    --filter @acore-wowdb/embed \
    --filter @acore-wowdb/server \
    -r build

# 镜像内门禁：对外 power.js gzip 体积必须 ≤ 15KB
RUN gzip -c apps/embed/dist/power.js | wc -c | \
    awk '{ if ($1 > 15360) { printf "power.js gzip 体积超限: %d bytes (> 15360)\n", $1; exit 1 } else { printf "power.js gzip = %d bytes\n", $1 } }'

# 导出最小生产依赖树（server + 其 workspace 依赖 shared/db 的编译产物）
RUN pnpm --filter @acore-wowdb/server deploy --prod /prod/server

# ============================================================
# Stage 2: 生产运行镜像
# ============================================================
FROM node:22.22-alpine AS production
WORKDIR /app

ARG BUILD_SHA=unknown
ARG BUILD_TIME=unknown
ARG APP_VERSION=0.1.0
# 服务端 CSP 的 img-src 在运行时读 VITE_ASSET_BASE_URL（apps/server/src/app.ts），SCF 控制台环境变量不覆写，故随镜像带入
ARG VITE_ASSET_BASE_URL=
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=9000 \
    APP_VERSION=${APP_VERSION} \
    BUILD_SHA=${BUILD_SHA} \
    BUILD_TIME=${BUILD_TIME} \
    VITE_ASSET_BASE_URL=${VITE_ASSET_BASE_URL}

RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

COPY --from=builder --chown=nodejs:nodejs /prod/server ./
COPY --from=builder --chown=nodejs:nodejs /app/apps/web/dist ./dist/public
COPY --from=builder --chown=nodejs:nodejs /app/apps/embed/dist/power.js ./dist/public/embed/power.js

USER nodejs

EXPOSE 9000

# 探针强制用 127.0.0.1：容器内 localhost 可能解析到 ::1，仅绑 IPv4 的服务会被误判不健康
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:9000/healthz || exit 1

CMD ["node", "dist/server.js"]
