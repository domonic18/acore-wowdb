# acore-wowdb

面向站点门户与私服生态的 **AzerothCore 3.3.5a（WLK 80 级）游戏数据库查询系统**（对标 [db.nfuwow.com/80/](https://db.nfuwow.com/80/)）：以 worldserver 的 `acore_world` 数据库（标准表）与 3.3.5a 客户端 `.dbc` 为数据源，构建深色魔兽主题的资料库 Web 站点，同时提供 Wowhead 风格对外悬浮 Tooltip 脚本与鉴权只读 MCP 接口。

> 仓库**不包含**任何游戏数据（`acore_world` 数据库、`.dbc`、MPQ 归档、图标 / 地图 / 模型 / 预览图资产）。游戏内容版权归暴雪所有，需由使用者从自己合法拥有的 3.3.5a 客户端与 AzerothCore 服务端自行准备。

## 核心能力

- **全量游戏资料库（深色魔兽主题）**：物品、套装、NPC、任务（含 DAG 任务链）、法术（含公式解析）、物体、成就、区域与副本（含多难度）、阵营、专业配方、坐骑与小宠物、头衔 / 货币 / 节日；数据可见性与实用度排序对标 `db.nfuwow.com/80/`
- **对外悬浮 Tooltip（对标 Wowhead Hover Tips）**：独立零依赖脚本 `/embed/power.js`（≤ 15KB gzipped + Shadow DOM 样式隔离），任何外部网站及同生态站点一行脚本接入，悬停本服物品 / 法术 / 任务 / 成就链接即显纯游戏原版黑框卡片，支持 `data-wowdb`（`ench` / `gems` / `pcs`）与可 CDN 缓存的 `GET /api/v1/tooltip/batch` 批量链接增强；单条链接可标 `data-wowdb="off"` 显式退出（无 Tooltip、不图标化 / 着色，供自绘条目图的 UI 使用）
- **交互工具与生态集成**：全站中英文实时搜索、刷新点交互地图、`?embed=1` iframe 无缝嵌入与高度上报协议、服务端 AoWoW 兼容 URL 重定向
- **鉴权 MCP 服务**：单端点 `POST /api/mcp` 无状态 Streamable HTTP，多令牌静态 Bearer 鉴权（全 CLI 管理，无 Web 后台）+ 五重安全闸门 + 围绕装备 / 任务 / 坐骑强化的 **18 个只读白名单工具** + 同步审计

## 技术栈

- **工程组织**：`pnpm workspaces` 七包 Monorepo（`apps/{web,embed,server,sync}` + `packages/{shared,db}` + `e2e`），仓库根 `Makefile` 为唯一命令入口；Node.js ≥ 22.14（< 23）+ pnpm 9.15.x（`packageManager` 钉版）
- **前端与 Tooltip SDK**：`apps/web`（React 19 + TypeScript 5.9 + Vite 6 + React Router 7 + Tailwind CSS v4 + TanStack Query v5）；`apps/embed`（独立零依赖 IIFE → `/embed/power.js` ≤ 15KB gzipped）
- **后端**：`apps/server`（Node.js 22 LTS + Express 5 + TypeScript 5.9 + Kysely + pg + ioredis + Zod + `@modelcontextprotocol/sdk`）
- **数据层与同步**：`packages/db` 管理 39 张表统一 Schema（35 张 `wowdb_*` 业务表 + 4 张 `wowdb_sys_*` 控制表，PostgreSQL 16；全文索引按目标库可用扩展三档自适应：pg_bigm 中文 2-gram → pg_trgm → 无索引）；离线同步器 `apps/sync` 只读融合 `acore_world` + `.dbc` 并走影子表 + 单事务切表
- **部署**：多阶段 `docker/Dockerfile`（`node:22.22-alpine`，端口 `9000`，`/healthz` 探针）产出单镜像（静态 SPA + API + Tooltip + MCP），可运行在任意容器 / 函数镜像平台；仓库内 `.github/workflows/` 的构建、部署与数据同步流水线是运营者参考实现

## 快速开始

### Level 0 · 空库启动（约 5 分钟）

环境要求：Node.js 22.14+、corepack、Docker（本地 PostgreSQL 16 + Redis 7 依赖栈；镜像自带 pg_bigm 作为可选增强，没有也能跑，见下方「使用现成 PostgreSQL」）。

```bash
cp .env.example .env   # 本地默认值即可直接启动；.env 永不入库
make install           # corepack enable + pnpm install --frozen-lockfile
make dev               # 起 PostgreSQL 16 + Redis 7，并行热重载 web(5173) + server(9000)
```

打开 <http://localhost:5173> 即可看到站点骨架（`GET http://localhost:9000/healthz` 返回版本回显）。此时派生库为空：列表为空 / 接口返回空数据属预期，接上 Level 1 的数据即可完整使用。不配置任何资产时前端自动降级：图标走首字母兜底色块，地图 / 3D 模型 / 生态预览图降级为文字占位，不发任何资产请求。

质量闸门（提交前必跑，单测零数据库零网络）：

```bash
make check             # 类型检查 + Lint/格式 + 单元测试
make build             # 全仓构建（含 apps/embed power.js gzip ≤ 15KB 门禁）
```

### Level 1 · 本地真实数据（只依赖开源可得数据）

准备两样自备数据（仓库与镜像均不携带）：

1. **AzerothCore 3.3.5a 的 `acore_world` MySQL 库**，二选一：
   - **本地导入（不需要现成服务端）**：`make world-up` 起一个 MySQL 8.0（`make dev-up` 不会启动它），再把 AzerothCore 官方仓库的 SQL 导进去：

     ```bash
     make world-up
     make world-import ARGS="/path/to/azerothcore/data/sql"   # 也接受仓库根 / 任意含 *.sql 的目录 / 单个 .sql
     ```

     导入按 AzerothCore 约定顺序（base → db_world → updates → custom，目录内按文件名升序）逐文件执行；`.env` 默认的 `ACORE_WORLD_MYSQL_*` 已指向它（首次启动自动创建只读账号）。彻底重置：`make world-down` 后删除 `workspace/world-mysql/data`。
   - **现成 worldserver 的只读副本**：把 `.env` 的 `ACORE_WORLD_MYSQL_*` 改指向它（同步器只需 `SELECT` 权限，不会写源库）。
2. **3.3.5a DBC 文件**：自备 **zhCN 3.3.5a（12340）客户端**，一条命令从其 `Data` 目录的 MPQ 归档提取同步器实际读取的 48 个 `.dbc` 到 `workspace/dbc/`：

   ```bash
   make sync ARGS="dbc extract --client /path/to/WoW/Data"   # 默认读 .env 的 MPQ_DIR → DBC_DIR；已存在跳过，--overwrite 重写
   make sync ARGS="dbc check"                                # 逐个校验与 3.3.5.12340 布局一致，有问题退出码 1
   ```

   同步器按 locale 索引 4 读中文名，原版 zhCN 客户端的 DBC 可直接使用；也可用任意 MPQ 工具手动提取 `DBFilesClient\*.dbc`，或直接复制现成 worldserver 的 `data/dbc`（与本服行为完全一致）。`make sync ARGS="dbc list"` 列出这 48 个布局的名称与字段数。

PostgreSQL 已由 Level 0 的 `make dev-up` 起好（`.env` 默认 `WOWDB_PG_URL` 即指向它），然后执行：

```bash
make migrate   # 应用 packages/db/migrations/*.sql（39 张表：35 业务 + 4 控制，幂等；全文索引按可用扩展自动选 pg_bigm → pg_trgm → 无，日志看 ftIndexMode）
make sync ARGS="full --entities npcs,zones,objects,vendors,quests,spells,items,dict"
make sync ARGS="verify"
```

- 实体顺序固定：`npcs → zones → objects → vendors → quests → spells → items → dict`（后置实体读取同轮前置实体，顺序不对质量守卫会失败）；完整口径另含可选的 `models` 与 `previews`（见 Level 2）。
- 本地 CLI 等价于 `pnpm --filter @acore-wowdb/sync start -- <ARGS>`；加 `--limit 500` 可做小样本冒烟（守卫放开全量比对）。
- `verify` 只读核对派生库行数、残留影子表与 Redis 版本键。
- 集成测试（可选）：`make test-integration` 需真实测试库 `<库名>_test`（由 `.env` 的 `WOWDB_PG_URL` 库名派生，本地 compose 已建好）+ 上述源库 + Redis；`make check` 不需要。
- 数据默认相对路径（`./workspace/dbc`、`./workspace/mpq`）以**仓库根**为基准解析。

### 使用现成 PostgreSQL（替代 compose 依赖栈里的数据库）

任何能建库的 PostgreSQL 16（托管 / 自建均可）都能用，不需要 pg_bigm，也不需要 Docker：

1. **建库与角色**（照 `docker/postgres/init/01-init.sh` 的口径；库名随意，下面的 `WOWDB_PG_URL` 指向它即可）：

   ```sql
   CREATE ROLE wowdb_sync LOGIN PASSWORD '…';   -- 建表 / 切表：库 owner
   CREATE ROLE wowdb_app  LOGIN PASSWORD '…';   -- 线上运行时：全表 SELECT + 控制表写入
   CREATE DATABASE acore_wowdb OWNER wowdb_sync ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C.UTF-8' TEMPLATE template0;
   ALTER DEFAULT PRIVILEGES FOR ROLE wowdb_sync IN SCHEMA public GRANT SELECT ON TABLES TO wowdb_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE wowdb_sync IN SCHEMA public GRANT USAGE ON SEQUENCES TO wowdb_app;
   ```

   控制表（`wowdb_sys_*`）的写权限由 `make migrate` 在表建好后自动授予（角色名默认 `wowdb_app`，不同时用 `WOWDB_RUNTIME_ROLE` 改；库中不存在该角色则跳过授权）。
2. **连接**：`.env` 的 `WOWDB_PG_URL` 指向该库（用 `wowdb_sync` 或任何有 `CREATE` 权限的角色），Redis 自备并把 `REDIS_URL` 指过去。
3. **迁移**：`make migrate`，日志里的 `ftIndexMode` 表示全文索引落法——
   - `bigm`：目标库已有 pg_bigm，DDL 原样执行（运营环境现状）；
   - `trgm`：migrate 自动 `CREATE EXTENSION pg_trgm`（PG 13+ 为 trusted 扩展，迁移角色对库有 `CREATE` 权限即可装）并把三条 `ft_search_index_*` 的操作符类换成 `gin_trgm_ops`。3-gram 对 ≥ 3 字的词走索引，**2 字中文词退化为顺序扫描**（结果集不变，只是慢）；
   - `none`：两个扩展都装不上（如托管库不给 `CREATE EXTENSION`），跳过三条全文索引并 warn 列出索引名，中文包含检索全部顺序扫描，其余功能完整。
   扩展若装在非 `public` schema，需保证连接的 `search_path` 能看到它。
4. **模式漂移**：`none` → 装好 `pg_trgm` / `pg_bigm` 后重跑 `make migrate` 自动补建索引；`trgm` → 想升 `bigm` 需先手工 `DROP INDEX ft_search_index_name_zh, ft_search_index_name_en, ft_search_index_sub_text_zh;` 再重跑（`CREATE INDEX IF NOT EXISTS` 不会替换已存在的索引）。

用 `docker compose` 但想换库名：`.env` 设 `WOWDB_PG_DATABASE`（默认 `acore_wowdb`，仅首次初始化生效，须与 `WOWDB_PG_URL` 的库名一致，小写 / ≤ 55 字符 / 不以 `_test` 结尾），init 脚本据此建 `<基名>` / `<基名>_test` / `<基名>_staging` 三库。

### Level 2 · 可选：资产管线与部署

- **资产管线（可选）**：图标源二选一，落盘出口支持 `local` / `cos` / `s3`，`.env.example` 的默认组合 `mpq` + `local` 不依赖任何外部服务：
  - 图标源：`mpq`（默认）从客户端 MPQ 归档枚举 `Interface\Icons\*.blp`，经内置 sharp 转 WebP；`acore-res` 走外部 acore-resouces HTTP 源（需 `ACORE_RES_*`）。生态预览图只有 acore-resouces 一个源。
  - 落盘出口：`local`（默认）写到 `LOCAL_ASSETS_DIR`（默认 `workspace/assets`，对象键即 `<COS_PREFIX>/…` 子路径），用任意静态服务器托管并把前端的 `VITE_ASSET_BASE_URL` 指过去（如 `python3 -m http.server 8000 --directory workspace/assets` → `http://127.0.0.1:8000/wowdb`）；`cos` 上传腾讯云 COS（需 `COS_*`）；`s3` 上传 Cloudflare R2 / MinIO 等 S3 兼容对象存储（需 `S3_*`，R2 的 `S3_REGION=auto`）。

  ```bash
  make sync ARGS="assets upload"          # 图标 → <COS_PREFIX>/icons/（需 MPQ_DIR，或 acore-res 源的 ACORE_RES_*）
  make sync ARGS="assets maps upload"     # 世界地图贴图 → <COS_PREFIX>/maps/（需 MPQ_DIR + DBC_DIR + ffmpeg）
  make sync ARGS="assets models upload"   # 3D 模型 → <COS_PREFIX>/models/（需已同步 models 实体 + MPQ_DIR）
  make sync ARGS="assets previews upload" # 生态预览图 → <COS_PREFIX>/previews/（需已同步 previews 实体 + ACORE_RES_*）
  ```

  四条管线都按落盘出口的 `<COS_PREFIX>/*-manifest.json` 增量。前端构建时把 `VITE_ASSET_BASE_URL` 设为资产公共前缀即可展示；留空则全部降级。对应数据实体 `models`（3D 模型，需 `DBC_DIR` + `MPQ_DIR`）与 `previews`（生态预览图，需 `ACORE_RES_*`）同样为可选扩展，不接入时省略即可。MPQ 归档与 DBC 均来自自备 3.3.5a 客户端。
- **运行期配置与令牌**：9 项运行期配置（`public_base_url` / `cors_allowed_origins` / `mcp_ip_rpm` / `api_ip_rpm` / `mcp_audit_timeout_ms` / `traffic_export_token_hash` / `edge_origin_token_hash` / `traffic_track_enabled` / `block_disguised_bots`）以数据库表 `wowdb_sys_config` 为准，前 7 项未录入时回落环境变量、后两项只有默认值，改库后 ≤30s 热生效，通过 `make config ARGS="list|set|unset|set-traffic-token|set-edge-origin-token"` 管理；`api_ip_rpm=0` 可热关闭普通只读 API 限流。MCP 令牌通过 `make mcp-token ARGS="create --name ..."` 管理（库中只存 SHA-256 哈希，明文仅输出一次）。完整变量说明见 [`.env.example`](./.env.example)。
- **生产部署**：`docker/Dockerfile` 产出单镜像，任意支持容器 / 函数镜像的平台均可部署（`docker/docker-compose.yml` 是本机全栈模拟栈，`make up` 启动）。仓库内流水线绑定运营者的 self-hosted runner 与腾讯云 COS / TCR / SCF，fork 仓库默认只运行质量闸门（`quality` job），部署 job 自动跳过。

  **独立生产 Docker（默认不启用）**：`docker/docker-compose.prod.yml` 提供 app + PG + Redis，三个服务均有健康检查、资源上限和日志轮转；PG/Redis 只在内部网络，应用经外部共享 Docker 网络接现有 Caddy。真实 env 和数据放在仓库外的 `DEPLOY_ROOT`，应用连接串与 PG 初始化口令分文件，部署机不现场构建、不自动迁移或恢复数据库。

  ```bash
  cp .env.prod.example /absolute/deploy-root/.env.prod
  cp .env.postgres.prod.example /absolute/deploy-root/.env.postgres
  chmod 600 /absolute/deploy-root/.env.prod /absolute/deploy-root/.env.postgres
  # 填值并预导入应用/PG 镜像后，仅首次显式 bootstrap：
  bash scripts/deploy/standalone-release.sh \
    --deploy-root /absolute/deploy-root \
    --image registry.example.com/namespace/acore-wowdb:main-0000000 --bootstrap
  # 后续发布去掉 --bootstrap，只换 app；失败自动回滚到状态文件中的上一镜像。
  DEPLOY_ROOT=/absolute/deploy-root bash scripts/backup/standalone-backup.sh
  DEPLOY_ROOT=/absolute/deploy-root bash scripts/backup/standalone-backup-heartbeat.sh
  ```

  Caddy 接入片段见 `docker/caddy/wowdb.caddy.example`，其容器须加入 `WOWDB_EDGE_NETWORK`。CI 仅在 main 且仓库变量 `STANDALONE_DEPLOY_ENABLED=true` 时走独立发布，并与 SCF 发布互斥；还需配置 `DEPLOY_HOST` / `DEPLOY_PATH`（变量）及 `DEPLOY_SSH_KEY` / `DEPLOY_KNOWN_HOSTS`（密钥），`WOWDB_PG_IMAGE` 可覆盖默认 PG 镜像名。`STANDALONE_BASE_URL` 可选，用于发布后的公网版本核验。异地备份上传、cron 告警包装和恢复演练在操作窗口配置，不由发布脚本隐式执行。

## 常用命令

| 命令 | 说明 |
|---|---|
| `make help` | 列出全部命令 |
| `make dev` / `make dev-up` / `make dev-down` | 依赖栈 + 热重载开发 / 仅起依赖栈 / 停依赖栈 |
| `make check` | 唯一质量闸门：类型检查 + Lint/格式 + 单元测试 |
| `make coverage` | 运行全仓单元测试并强制各包覆盖率门槛（Vitest v8，门槛见各包 `vitest.config.ts`） |
| `make build` | 全仓构建（含 `power.js` 体积门禁） |
| `make migrate` | 应用派生库表结构（幂等，需 `.env` 的 `WOWDB_PG_URL`；全文索引按可用扩展三档自适应） |
| `make sync ARGS="..."` | 本地运行同步器（默认 `verify`；`dbc list/check/extract` 零数据库零网络） |
| `make world-up` / `make world-down` | 启动 / 停止可选的本地 `acore_world` 源库（MySQL 8.0，数据保留） |
| `make world-import ARGS="<path>"` | 向本地源库导入 AzerothCore SQL |
| `make test-integration` | 集成测试（真实 `<库名>_test` + Redis + 源库） |
| `make test-e2e` | Playwright E2E（规划中：当前仅保留 healthz 冒烟脚手架，未挂 CI） |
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
docker/          # 应用镜像 + PostgreSQL（含 pg_bigm，可选增强）镜像、可选 world-mysql 源库与 compose
scripts/         # 部署、备份与本地数据准备脚本（deploy/ backup/ dev/）
workspace/       # 宿主机持久化目录（bind mount，9 子目录；游戏数据与资产产物请放这里，已 gitignore）
```

各一级目录的详细约定见对应 `CLAUDE.md`。
