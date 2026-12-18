# acore-wowdb

面向站点门户及本服生态的 AzerothCore 3.3.5a（WLK 80 级）魔兽世界游戏数据库查询系统（对标 [db.nfuwow.com/80/](https://db.nfuwow.com/80/)），基于本服运行中 worldserver 的最新数据库（`acore_world` 标准表 + 245 个 `.dbc`），同时提供 Wowhead 风格对外悬浮 Tooltip 脚本与鉴权 MCP 接口供 AI Agent 检索游戏数据。

## 核心能力

- **全量游戏资料库（深色魔兽主题）**：物品、套装、NPC、任务（含 DAG 任务链）、法术（含公式解析）、物体、成就、区域与副本（含多难度）、阵营、专业配方、坐骑与小宠物、头衔/货币/节日；数据可见性与实用度排序对标 `db.nfuwow.com/80/`
- **对外悬浮 Tooltip（对标 Wowhead Hover Tips）**：独立零依赖脚本 `/embed/power.js`（≤ 15KB gzipped + Shadow DOM 样式隔离），任何外部网站及同生态站点一行脚本接入，悬停本服物品/法术/任务/成就链接即显纯游戏原版黑框卡片，支持 `data-wowdb`（`ench`/`gems`/`pcs`）与可 CDN 缓存的 `GET /api/v1/tooltip/batch` 批量链接增强
- **交互工具与生态集成**：全站中英文实时搜索、刷新点交互地图、80 级天赋模拟器、`?embed=1` iframe 无缝嵌入与高度上报协议、服务端 AoWoW 兼容 URL 重定向
- **鉴权 MCP 服务**：单端点 `POST /api/mcp` 无状态 Streamable HTTP，多令牌静态 Bearer 鉴权（全 CLI 管理，无 Web 后台）+ 五重安全闸门 + 围绕装备/任务/坐骑强化的 **18 个只读白名单工具** + SCF 安全同步审计

## 技术栈与部署

- **工程组织**：`pnpm workspaces` 六包 Monorepo（`apps/{web,embed,server,sync}` + `packages/{shared,db}`），仓库根 `Makefile` 为唯一命令入口（`make dev` / `make check` / `make sync` / `make mcp-token` / `make backup`）
- **前端与 Tooltip SDK**：`apps/web`（React 19 + TypeScript 5.9 + Vite 6 + React Router 7 + Tailwind CSS v4 + shadcn/ui + TanStack Query v5 / Table v8）；`apps/embed`（独立零依赖 IIFE → `/embed/power.js` ≤ 15KB gzipped）
- **后端**：`apps/server`（Node.js 22 LTS + Express 5 + TypeScript 5.9 + Kysely + pg + ioredis + Zod + `@modelcontextprotocol/sdk`）
- **数据层与同步**：`packages/db` 管理 38 张表统一 Schema（35 张 `wowdb_*` 业务表 + 3 张 `wowdb_sys_*` 控制表，PostgreSQL 16 + pg_bigm 中文 2-gram 索引）；离线同步器 `apps/sync` 通过 GitHub Actions `sync.yml` 在 `self-hosted` runner 手动按环境触发（只读融合 `acore_world` + `.dbc`），`staging` / `production` 各自对接独立数据库 `acore_wowdb`；图标资产（约 2.6 万张 WebP）、世界地图贴图（MPQ 提取 WorldMap 贴图 4×3 拼图 + ffmpeg 转 PNG）、3D 模型资产（MPQ 提取 M2 / SKIN / BLP）与生态预览图（acore-resouces 坐骑 / 宠物 / NPC 截图）由同一工作流增量上传至自有腾讯云 COS（公共读 + 长缓存，进度记在桶内 manifest），主站与 `power.js` 共用同一份
- **部署**：多阶段 `docker/Dockerfile`（`node:22.14-alpine`，端口 `9000`，`/healthz` 探针，独立子域名如 `https://db.example.com` 根路径部署）→ GitHub Actions 推 TCR → 腾讯云 SCF 容器镜像函数（`UpdateFunctionCode`）

## 快速开始

```bash
cp .env.example .env   # 本地默认值即可直接启动；.env 永不入库
make install           # corepack enable + pnpm install --frozen-lockfile（Node 22.14 / pnpm 9.15.9）
make dev               # 起 PostgreSQL 16（含 pg_bigm）+ Redis 7 依赖栈，并行热重载 web(5173) + server(9000)
make check             # 唯一质量闸门：类型检查 + Lint/格式 + 单元测试
make build             # 全仓构建（含 apps/embed power.js gzip ≤ 15KB 门禁）
```

当前进度（M0 工程骨架已完成；M1a / M1b 已交付物品、套装、NPC、区域、物体、任务、法术 / 坐骑、成就、阵营、专业、事件、头衔、货币等资料库页面与全站图标 / 地图贴图 / 3D 模型 / 生态预览图资产，详情页内嵌游戏内地图标注、WebGL 3D 模型预览与生态预览图，以及鉴权 MCP 服务与令牌 CLI）与里程碑状态见 [`docs/plan/development-plan.md`](./docs/plan/development-plan.md)。

## 文档导航

> `docs/` 为内部需求与架构文档，暂未随公开仓库发布；下方链接仅在持有该目录的本地工作区可用。

完整需求、架构与工程规范（已评审定稿 v1.1）见 [`docs/README.md`](./docs/README.md)：

- 需求基准：[`docs/requirement/01-需求规格说明书.md`](./docs/requirement/01-需求规格说明书.md)
- 架构总览与工程规范：[`docs/arch/00-架构总览与工程规范.md`](./docs/arch/00-架构总览与工程规范.md)
- 总体架构与 SCF 运行期设计：[`docs/arch/01-总体架构设计.md`](./docs/arch/01-总体架构设计.md)
- 数据库与同步架构：[`docs/arch/02-数据库与同步架构设计.md`](./docs/arch/02-数据库与同步架构设计.md)
- MCP 接口设计规范：[`docs/arch/03-MCP接口设计规范.md`](./docs/arch/03-MCP接口设计规范.md)
- 测试策略与质量规范：[`docs/arch/04-测试策略与质量规范.md`](./docs/arch/04-测试策略与质量规范.md)
- CI/CD、Docker 与运维部署规范：[`docs/arch/05-CICD与运维部署规范.md`](./docs/arch/05-CICD与运维部署规范.md)
