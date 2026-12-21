# acore-wowdb — Claude Code AI 上下文（根）

> 本文件是 AI 协作的**入口与总纲**：项目定位、代码目录登记、通用工程规则。
> 各代码目录的专属规则见对应 `CLAUDE.md`；架构与规范的唯一真相源是 [`docs/arch/00-架构总览与工程规范.md`](docs/arch/00-架构总览与工程规范.md)，进度状态真相源是 [`docs/plan/development-plan.md`](docs/plan/development-plan.md)。
> 注：`docs/` 为内部文档，未随公开仓库发布，上述链接仅在本地工作区可用。

## 1. 项目定位

面向站点门户及本服生态的 **AzerothCore 3.3.5a（WLK 80 级）游戏数据库查询系统**（对标 `db.nfuwow.com/80/`）：以本服运行中 worldserver 的 `acore_world`（标准表）+ 3.3.5a 客户端 `.dbc`（同步器实际读取 47 个，注册表 `DBC_LAYOUTS`）为唯一数据源，提供

1. 深色魔兽主题的 Web 资料库（`apps/web` + `apps/server`）；
2. 对外 Wowhead 风格悬浮 Tooltip SDK（`apps/embed` → `/embed/power.js`）；
3. 鉴权只读 MCP 服务（`POST /api/mcp`，令牌全 CLI 管理）。

**三条不可妥协的边界**：

- 对 `acore_world` **严格只读、零 DDL**；线上服务不持有源库凭据。
- 运行时只读派生库 `acore_wowdb`（默认库名，可由 `WOWDB_PG_DATABASE` 配置；PostgreSQL 16，35 张 `wowdb_*` 业务表 + 4 张 `wowdb_sys_*` 控制表）。
- `apps/sync` 源码与源库凭据**绝不进入生产镜像**。

## 2. 代码目录登记表

| 目录 | 包名 | 职责 | 专属规则 |
|------|------|------|----------|
| `apps/server` | `@acore-wowdb/server` | Express 5 六层架构：REST / Tooltip / MCP / 静态托管 / 令牌 CLI | [apps/server/CLAUDE.md](apps/server/CLAUDE.md) |
| `apps/web` | `@acore-wowdb/web` | 主站 SPA（React 19 + Vite 6 + Tailwind v4，Feature-First） | [apps/web/CLAUDE.md](apps/web/CLAUDE.md) |
| `apps/embed` | `@acore-wowdb/embed` | 零运行时依赖 Tooltip SDK → `dist/power.js`（≤15KB gzip） | [apps/embed/CLAUDE.md](apps/embed/CLAUDE.md) |
| `apps/sync` | `@acore-wowdb/sync` | 离线 ETL 同步器 `wowdb-sync`（五段式管道 + 原子切表；零数据库的 `dbc list / check / extract` 本地 DBC 工具；独立资产管线，落盘出口按 `ASSETS_SINK` 二选一（COS / 本地目录）：`assets upload` 图标（源按 `ICON_SOURCE` 二选一：acore-resouces HTTP / MPQ 归档 BLP → sharp → WebP）、`assets maps upload` MPQ 世界地图贴图 4×3 拼图 + ffmpeg → PNG、`assets models upload` MPQ 3D 模型 M2 / SKIN / BLP、`assets previews upload` acore-resouces 生态预览图） | [apps/sync/CLAUDE.md](apps/sync/CLAUDE.md) |
| `packages/shared` | `@acore-wowdb/shared` | 零框架契约层（zod 契约 + 3.3.5a 常量 + 纯工具） | [packages/shared/CLAUDE.md](packages/shared/CLAUDE.md) |
| `packages/db` | `@acore-wowdb/db` | 39 张表 PostgreSQL DDL + Kysely 强类型 + 权威表清单 + 连接串解析 `parsePgUrl` | [packages/db/CLAUDE.md](packages/db/CLAUDE.md) |
| `e2e` | `@acore-wowdb/e2e` | 顶层 Playwright 端到端测试（规划中：当前仅 healthz 冒烟脚手架） | —（规则同 `docs/arch/04`） |
| `docker/` | — | `Dockerfile`（SCF 单镜像）+ `postgres/`（派生库镜像：PG 16 + pg_bigm + 三库初始化）+ `world-mysql/`（可选的本地 `acore_world` 源库 init：MySQL 8.0 + 只读账号，compose profile `world-mysql`）+ 生产/开发 compose | `docs/arch/05` |
| `scripts/` | — | `deploy/`（SCF 更新镜像）、`edge/`（EdgeOne 清边缘缓存：独立 npm 工具，生产 sync 切表后自动调用）、`backup/`（pg_dump 逻辑备份）、`dev/`（`world-import.sh` 向本地源库导入 AzerothCore SQL） | `docs/arch/05` |
| `workspace/` | — | 宿主机持久化（bind mount，9 子目录各带 `.gitkeep`：postgres / redis / dbc / mpq / cache / backups / logs / world-mysql / assets） | `docs/arch/05` |

**新增或重命名一级代码目录时，必须在同一提交内同步**：本表、`docs/arch/00` 目录树、`pnpm-workspace.yaml`。

## 3. 通用工程规则

### 3.1 命令入口

仓库唯一命令入口是 `Makefile`（`make help` 查看全部）；质量闸门只有一个：

```bash
make install           # corepack enable + pnpm install --frozen-lockfile
make dev-up            # 启动本地 PostgreSQL 16 + Redis 7 开发依赖栈
make dev-down          # 停止本地开发依赖栈
make dev               # 起 PostgreSQL/Redis 依赖栈 + 并行热重载 web/server
make check             # 类型检查 + Lint/格式 + 单元测试（提交前必跑；等价 pnpm check）
make test              # 运行全仓单元测试
make coverage          # 运行全仓单元测试并强制各包覆盖率门槛（只升不降）
make test-integration  # 集成测试：真实测试库（<库名>_test）+ Redis + 本地 MySQL 源库（先 make dev-up / world-up）
make test-e2e          # 顶层 Playwright E2E 冒烟（规划中；需先 make up 并导出 E2E_BASE_URL）
make build             # 全仓构建（含 power.js 体积门禁）
make migrate           # 应用 packages/db/migrations/*.sql（幂等）
make sync              # 本地同步器（默认 verify；支持 ARGS="full --entities items" 与零数据库的 ARGS="dbc list|check|extract"）
make world-up          # 启动可选的本地 acore_world 源库（MySQL 8.0；make dev-up 不带）
make world-down        # 停止并移除本地 acore_world 源库容器（数据保留）
make world-import      # 向本地源库导入 AzerothCore SQL（ARGS="/path/to/azerothcore/data/sql"）
make up                # 启动本地全栈容器模拟栈（app + postgres + redis）
make down              # 停止本地全栈容器模拟栈
make logs              # 查看本地全栈容器日志
make mcp-token         # MCP 令牌 CLI（ARGS="create|list|rotate|revoke|stats|cleanup ..."）
make config            # 运行期系统配置 CLI（wowdb_sys_config：list / set / unset / set-traffic-token / set-edge-origin-token）
make edge-purge        # 清理 EdgeOne 边缘缓存（生产 sync 切表后：ARGS="/api/v1/"；单个 URL：ARGS="--type url /embed/power.js"）
make backup            # PostgreSQL 逻辑备份 + 14 天清理
```

### 3.2 依赖与版本

- 包管理只用 **pnpm**（`packageManager` 已钉版），禁止混用 npm / yarn 产生第二份锁文件；跨包版本统一走 `pnpm-workspace.yaml` 的 `catalog:`。
- 内部包依赖一律 `"workspace:*"`；**禁止跨端源码 import**（如 `apps/web` 直接 import `apps/server` 源码），共享协议必须下沉到 `packages/*`。
- 依赖升级必须整仓验证 `make check && make build`；不在 `docs/arch/01` 已定稿的大版本上擅自跨越。

### 3.3 编码红线（ESLint 9 Flat Config 静态拦截）

| 红线 | 说明 |
|------|------|
| 禁止 `any` | 外部入参与 JSON 产物一律经 Zod parse 后进入领域层 |
| 配置单一入口 | 仅 `*/src/config/env.ts` 可读 `process.env` |
| 禁止 XSS 写入 | `apps/embed` / `apps/web` 禁 `innerHTML`、`outerHTML`、`document.write`、`dangerouslySetInnerHTML` |
| 分层边界 | `routes/`、`mcp/` 禁止直连 `repositories/`、`db/`；`packages/shared` 禁 Node/框架依赖；`apps/web` 禁服务端与 Node 模块 |
| 日志统一 | `apps/server` / `apps/sync` 禁 `console`（CLI 入口例外），统一 pino |
| SQL 参数化 | 100% 经 Kysely；禁止字符串拼接 SQL |

### 3.4 命名与风格

- 非组件源码 `kebab-case.ts`；React 组件 `PascalCase.tsx`；单测就近同名 `.test.ts(x)`。
- 常量 `UPPER_SNAKE_CASE`；类型/组件 `PascalCase`；函数/变量/DTO `camelCase`；数据库表与列 `snake_case`（仓储层统一映射为 `camelCase` DTO）。
- Prettier：2 空格、单引号、行宽 100、尾随逗号、LF。
- 注释只写 WHY（3.3.5a 隐含规则、位掩码约定、反直觉约束），不写 WHAT。

### 3.5 测试

- 单测**就近**（`src/**/*.test.ts`），集成测试放包内 `tests/`，E2E 放顶层 `e2e/`；**不设顶层 `tests/` 混放单测**。
- 用例描述统一「当 <前置条件> 时应 <预期结果>」；表驱动优先 `it.each`。
- 单元测试零网络 / 零数据库；集成测试必须打真实测试库与 Redis（禁止 Mock 数据库）。

### 3.6 每轮迭代 CodeReview 流程

1. 跑 `make check`（红则先修，不带红灯收尾）。
2. 按 `docs/arch/00` §2 分层、`docs/arch/04` 测试规范与各目录 `CLAUDE.md` 的「架构强制项」逐条自查。
3. 涉及表结构 / 契约 / 路由 / 配置变更时，确认同提交已同步：`packages/db`（DDL + `schema.ts` + `tables.ts`）、`packages/shared` 契约、`.env.example`、`docs/arch/*`。
4. 问题清零后再收尾；评审结论落 `docs/arch/NN-*-评审*.md`（可勾选清单）。

## 4. 提交与文档

- Conventional Commits：`<type>(<scope>): <subject>`（例：`feat(server): add mount mcp tools`）。
- `docs/` 五段式：`requirement/`（需求基准）、`arch/`（架构真相源）、`plan/development-plan.md`（状态真相源，只更新状态不回填过程）、`research/`（选填）。
- `.env` 永不入库；新增配置必须同步 `.env.example`（用途 + 默认值 + 代码落点）。

## 5. 安全

- 密钥只经环境变量 / 控制台注入；`VITE_*` 变量会进浏览器产物，严禁放密钥。
- MCP 令牌仅存 SHA-256 哈希，比对必须 `crypto.timingSafeEqual`；日志禁止落令牌、Cookie、连接串。
- 容器非 root（`nodejs:1001`）运行，容器内 `HOST=0.0.0.0`，对外暴露由端口映射 / SCF 网关收敛。
