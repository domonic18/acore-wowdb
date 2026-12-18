# acore-wowdb

面向站点门户与私服生态的 **AzerothCore 3.3.5a（WLK 80 级）游戏数据库查询系统**（对标 [db.nfuwow.com/80/](https://db.nfuwow.com/80/)）：以 worldserver 的 `acore_world` 数据库（标准表）与 245 个 `.dbc` 为数据源，构建深色魔兽主题的资料库 Web 站点，同时提供 Wowhead 风格对外悬浮 Tooltip 脚本与鉴权只读 MCP 接口。

> 仓库**不包含**任何游戏数据（`acore_world` 数据库、`.dbc`、MPQ 归档、图标 / 地图 / 模型 / 预览图资产）。游戏内容版权归暴雪所有，需由使用者从自己合法拥有的 3.3.5a 客户端与 AzerothCore 服务端自行准备。

## 核心能力

- **全量游戏资料库（深色魔兽主题）**：物品、套装、NPC、任务（含 DAG 任务链）、法术（含公式解析）、物体、成就、区域与副本（含多难度）、阵营、专业配方、坐骑与小宠物、头衔 / 货币 / 节日；数据可见性与实用度排序对标 `db.nfuwow.com/80/`
- **对外悬浮 Tooltip（对标 Wowhead Hover Tips）**：独立零依赖脚本 `/embed/power.js`（≤ 15KB gzipped + Shadow DOM 样式隔离），任何外部网站及同生态站点一行脚本接入，悬停本服物品 / 法术 / 任务 / 成就链接即显纯游戏原版黑框卡片，支持 `data-wowdb`（`ench` / `gems` / `pcs`）与可 CDN 缓存的 `GET /api/v1/tooltip/batch` 批量链接增强
- **交互工具与生态集成**：全站中英文实时搜索、刷新点交互地图、80 级天赋模拟器、`?embed=1` iframe 无缝嵌入与高度上报协议、服务端 AoWoW 兼容 URL 重定向
- **鉴权 MCP 服务**：单端点 `POST /api/mcp` 无状态 Streamable HTTP，多令牌静态 Bearer 鉴权（全 CLI 管理，无 Web 后台）+ 五重安全闸门 + 围绕装备 / 任务 / 坐骑强化的 **18 个只读白名单工具** + 同步审计

## 技术栈

- **工程组织**：`pnpm workspaces` 六包 Monorepo（`apps/{web,embed,server,sync}` + `packages/{shared,db}`），仓库根 `Makefile` 为唯一命令入口；Node.js ≥ 22.14（< 23）+ pnpm 9.15.x（`packageManager` 钉版）
- **前端与 Tooltip SDK**：`apps/web`（React 19 + TypeScript 5.9 + Vite 6 + React Router 7 + Tailwind CSS v4 + shadcn/ui + TanStack Query v5 / Table v8）；`apps/embed`（独立零依赖 IIFE → `/embed/power.js` ≤ 15KB gzipped）
- **后端**：`apps/server`（Node.js 22 LTS + Express 5 + TypeScript 5.9 + Kysely + pg + ioredis + Zod + `@modelcontextprotocol/sdk`）
- **数据层与同步**：`packages/db` 管理 39 张表统一 Schema（35 张 `wowdb_*` 业务表 + 4 张 `wowdb_sys_*` 控制表，PostgreSQL 16 + pg_bigm 中文 2-gram 索引）；离线同步器 `apps/sync` 只读融合 `acore_world` + `.dbc` 并走影子表 + 单事务切表
- **部署**：多阶段 `docker/Dockerfile`（`node:22.14-alpine`，端口 `9000`，`/healthz` 探针）产出单镜像（静态 SPA + API + Tooltip + MCP），可运行在任意容器 / 函数镜像平台；仓库内 `.github/workflows/` 的构建、部署与数据同步流水线是运营者参考实现

## 快速开始

### Level 0 · 空库启动（约 5 分钟）

环境要求：Node.js 22.14+、corepack、Docker（本地 PostgreSQL 16 含 pg_bigm + Redis 7 依赖栈）。

```bash
cp .env.example .env   # 本地默认值即可直接启动；.env 永不入库
make install           # corepack enable + pnpm install --frozen-lockfile
make dev               # 起 PostgreSQL 16（含 pg_bigm）+ Redis 7，并行热重载 web(5173) + server(9000)
```

打开 <http://localhost:5173> 即可看到站点骨架（`GET http://localhost:9000/healthz` 返回版本回显）。此时派生库为空：列表为空 / 接口返回空数据属预期，接上 Level 1 的数据即可完整使用。不配置任何资产时前端自动降级：图标走首字母兜底色块，地图 / 3D 模型 / 生态预览图降级为文字占位，不发任何资产请求。

质量闸门（提交前必跑，单测零数据库零网络）：

```bash
make check             # 类型检查 + Lint/格式 + 单元测试
make build             # 全仓构建（含 apps/embed power.js gzip ≤ 15KB 门禁）
```

### Level 1 · 本地真实数据（只依赖开源可得数据）

准备两样自备数据（仓库与镜像均不携带）：

1. **AzerothCore 3.3.5a 的 `acore_world` MySQL 库**：自行部署 MySQL 8 并导入 AzerothCore 官方数据（或使用现成 worldserver 的只读副本），在 `.env` 中填写 `ACORE_WORLD_MYSQL_*`（同步器只需 `SELECT` 权限，不会写源库）。
2. **3.3.5a DBC 文件**：从自备 3.3.5a 客户端用社区常用的 DBC 提取工具导出全部 `.dbc`（完整字段布局的 WDBC，本服口径为 locale 展开版、仅 zhCN 有值），放进 `workspace/dbc/`（或改 `.env` 的 `DBC_DIR` 指向所在目录）。同步前会校验文件头字段数与声明布局一致，不匹配会明确报错。

PostgreSQL 已由 Level 0 的 `make dev-up` 起好（`.env` 默认 `WOWDB_PG_URL` 即指向它），然后执行：

```bash
make migrate   # 应用 packages/db/migrations/*.sql（39 张表：35 业务 + 4 控制，幂等）
make sync ARGS="full --entities npcs,zones,objects,vendors,quests,spells,items,dict"
make sync ARGS="verify"
```

- 实体顺序固定：`npcs → zones → objects → vendors → quests → spells → items → dict`（后置实体读取同轮前置实体，顺序不对质量守卫会失败）；完整口径另含可选的 `models` 与 `previews`（见 Level 2）。
- 本地 CLI 等价于 `pnpm --filter @acore-wowdb/sync start -- <ARGS>`；加 `--limit 500` 可做小样本冒烟（守卫放开全量比对）。
- `verify` 只读核对派生库行数、残留影子表与 Redis 版本键。
- 集成测试（可选）：`make test-integration` 需真实测试库 `acore_wowdb_test`（本地 compose 已建好）+ 上述源库 + Redis；`make check` 不需要。
- 数据默认相对路径（`./workspace/dbc`、`./workspace/mpq`）以**仓库根**为基准解析。

### Level 2 · 可选：资产管线与部署

- **资产上传（可选）**：配置 `.env` 的 `COS_*`（对象存储凭据与桶）后按 manifest 增量上传；地图 / 模型还需客户端 MPQ 归档（`MPQ_DIR`）、DBC（`DBC_DIR`）与本机 `ffmpeg`（`FFMPEG_PATH`）；图标 / 预览图还需外部图标与预览图 HTTP 源（`ACORE_RES_*`）：

  ```bash
  make sync ARGS="assets upload"          # 图标 → <COS_PREFIX>/icons/
  make sync ARGS="assets maps upload"     # 世界地图贴图 → <COS_PREFIX>/maps/
  make sync ARGS="assets models upload"   # 3D 模型 → <COS_PREFIX>/models/
  make sync ARGS="assets previews upload" # 生态预览图 → <COS_PREFIX>/previews/
  ```

  前端构建时把 `VITE_ASSET_BASE_URL` 设为对象存储 / CDN 公共前缀即可展示资产；留空则全部降级。对应数据实体 `models`（3D 模型，需 `DBC_DIR` + `MPQ_DIR`）与 `previews`（生态预览图，需 `ACORE_RES_*`）同样为可选扩展，不接入时省略即可。MPQ 归档与 DBC 均来自自备 3.3.5a 客户端。
- **运行期配置与令牌**：6 项运行期开关（`public_base_url` / `cors_allowed_origins` / `mcp_ip_rpm` / `mcp_audit_timeout_ms` / `traffic_export_token_hash` / `traffic_track_enabled`）以数据库表 `wowdb_sys_config` 为准、未录入的行回落环境变量，改库后 ≤30s 热生效，通过 `make config ARGS="list|set|unset|set-traffic-token"` 管理；MCP 令牌通过 `make mcp-token ARGS="create --name ..."` 管理（库中只存 SHA-256 哈希，明文仅输出一次）。完整变量说明见 [`.env.example`](./.env.example)。
- **生产部署**：`docker/Dockerfile` 产出单镜像，任意支持容器 / 函数镜像的平台均可部署（`docker/docker-compose.yml` 是本机全栈模拟栈，`make up` 启动）。仓库内流水线绑定运营者的 self-hosted runner 与腾讯云 COS / TCR / SCF，fork 仓库默认只运行质量闸门（`quality` job），部署 job 自动跳过。

## 常用命令

| 命令 | 说明 |
|---|---|
| `make help` | 列出全部命令 |
| `make dev` / `make dev-up` / `make dev-down` | 依赖栈 + 热重载开发 / 仅起依赖栈 / 停依赖栈 |
| `make check` | 唯一质量闸门：类型检查 + Lint/格式 + 单元测试 |
| `make build` | 全仓构建（含 `power.js` 体积门禁） |
| `make migrate` | 应用派生库表结构（幂等，需 `.env` 的 `WOWDB_PG_URL`） |
| `make sync ARGS="..."` | 本地运行同步器（默认 `verify`） |
| `make test-integration` | 集成测试（真实 `acore_wowdb_test` + Redis + 源库） |
| `make test-e2e` | Playwright E2E（需先 `make up` 并导出 `E2E_BASE_URL`） |
| `make up` / `make down` / `make logs` | 全栈容器模拟栈（app + postgres + redis） |
| `make backup` | PostgreSQL 逻辑备份（`pg_dump -Fc`，保留 14 天） |
| `make mcp-token ARGS="..."` | MCP 令牌生命周期 CLI |
| `make config ARGS="..."` | 运行期系统配置 CLI（`wowdb_sys_config`） |

## 目录结构

```
apps/server      # Express 5 六层架构：REST / Tooltip / MCP / 静态托管 / 令牌与配置 CLI
apps/web         # 主站 SPA（React + Vite，Feature-First）
apps/embed       # 零依赖 Tooltip SDK → power.js
apps/sync        # 离线 ETL 同步器 + 资产管线（不打入生产镜像）
packages/shared  # 零框架契约层（Zod 契约 + 3.3.5a 常量 + 纯工具）
packages/db      # 39 张表 DDL + Kysely 类型 + 权威表清单
docker/          # 应用镜像 + PostgreSQL（含 pg_bigm）镜像与 compose
scripts/         # 部署与备份脚本
workspace/       # 宿主机持久化目录（bind mount；游戏数据请放这里，已 gitignore）
```

各一级目录的详细约定见对应 `CLAUDE.md`。
