# @acore-wowdb/sync — Claude Code AI 上下文

> 本目录规则是对仓库根 [CLAUDE.md](../../CLAUDE.md) 的补充，通用规则以根文件为准。

## 1. 定位 / 技术栈

- **定位**：离线 ETL 同步器 `wowdb-sync`——把 `acore_world`（只读）与 245 个 `.dbc` 合并构建为 32 张 `wowdb_*` 业务表，并通过影子表 + 单语句原子 `RENAME TABLE` 零停机切换。
- **技术栈**：TypeScript 5.9（NodeNext ESM）+ zod 4 + mysql2 + pino；`tsx` 直接运行 CLI。
- **红线**：本包源码**绝不打入 SCF 生产镜像**（见 `.dockerignore` 与 `docker/Dockerfile`）；线上函数不持有 `ACORE_WORLD_*` 凭据。

## 2. 开发命令

```bash
make migrate                                                         # 幂等建表（35 张表）
pnpm --filter @acore-wowdb/sync start -- verify                      # 本地只读校验
pnpm --filter @acore-wowdb/sync start -- verify --target staging     # 校验 staging 命名空间（版本键前缀 wowdb:staging:）
pnpm --filter @acore-wowdb/sync start -- full --entities items       # 全量物品同步（原子切表）
pnpm --filter @acore-wowdb/sync start -- full --entities npcs        # 全量 NPC 同步（creatures / spawns / search_index npc）
pnpm --filter @acore-wowdb/sync start -- full --entities items,npcs  # 两实体顺序执行，sync.yml 固定用此口径
pnpm --filter @acore-wowdb/sync start -- full --entities npcs --limit 500  # 限量冒烟（守卫放开全量比对）
pnpm --filter @acore-wowdb/sync typecheck
pnpm --filter @acore-wowdb/sync test                                 # 纯内存单测
make test-integration                                                # 真实库切表集成测试
```

正式同步走 GitHub Actions `sync.yml`（`workflow_dispatch` @ self-hosted runner，手动选 staging / production；非 dry_run 先 `migrate` 幂等补表结构再 `full --entities items,npcs`，服务端不执行迁移）。
`--target` 显式给出时版本键前缀固定为 `wowdb:<target>:`，与该环境服务端的 `REDIS_KEY_PREFIX` 对齐；
省略时 target 由 `APP_ENV` 推导、前缀取 `REDIS_KEY_PREFIX`（本地默认 `wowdb:dev:`）。

## 3. 目录结构约定（五段式 ETL）

```
src/
├── config/      # env.ts（Zod fail-fast，唯一 process.env 读取点）
├── extractors/  # 只读批量拉取 acore_world（item / loot：creature + reference + disenchant 三类模板 / creature_template / creature 刷新点）+ 二进制解析 .dbc
│                #   dbc/{wdbc,layouts,dbc-source}.ts：ItemDisplayInfo / CreatureDisplayInfo / CreatureFamily / CreatureType
├── parsers/     # 纯函数：掉落递归展开（loot.ts）、cu_flags 可见性（visibility.ts，物品 + NPC）
├── builders/    # 组装业务宽表与反查表记录流（item / item-source：生物掉落 + 分解产物 / creature / spawn / search-index）
├── loaders/     # 迁移（1050 / 1060 / 1061 视为幂等跳过）、scope（ITEM / NPC_SCOPE_TABLES）、search-carry-over、影子表建表/写入、质量守卫、原子 RENAME、sync_runs、Redis 版本键
├── pipelines/   # 按实体串联五段式同步管道（items.pipeline.ts / npcs.pipeline.ts，结构同构）
├── logger.ts    # pino 日志（输出至 stderr，保持 stdout 纯净 JSON）
└── cli.ts       # CLI 入口（migrate / full --entities / verify / help）
tests/
├── fixtures/    # 3.3.5a 黄金回归样本（loot-cases.json、迷你 DBC 等）
├── helpers/     # 测试构造器（wdbc-builder.ts）
└── *.integration.test.ts  # 真实 acore_world + acore_wowdb_test 集成测试（独立 vitest.integration.config.ts）
```

**依赖方向（强制）**：`parsers/` 必须是**零数据库 / 零文件 I/O 的纯函数**；只允许依赖 `@acore-wowdb/shared`、`@acore-wowdb/db` 与 mysql2/pino/zod；禁止引入 `apps/server`、`apps/web`、`apps/embed`（ESLint 静态阻断）。

## 4. 编码规范

### 命名约定

| 类型 | 规范 | 示例 |
|------|------|------|
| 文件 | `kebab-case.ts`；仓储/构建器可用 `<domain>.builder.ts` | `visibility.ts` |
| 纯函数 | `camelCase` 动词开头 | `classifyVisibility` |
| 记录类型 | `<Entity>Record` / `<Entity>Input` | `VisibilityInput` |

### 架构强制项（违反视为事故级）

1. **源库只读**：`acore_world` 账号只有 `SELECT`，代码中禁止出现针对源库的 `INSERT/UPDATE/DELETE/DDL`。
2. **切表必须走影子表且按实体 scope**：写入 `wowdb_*__next`，质量守卫通过后用**单条** `RENAME TABLE` 原子切换该实体的 scope 表（`ITEM_SCOPE_TABLES` / `NPC_SCOPE_TABLES`，最终收敛至 `CONTENT_TABLES` 全部 32 张）；`wowdb_sys_*` 三张控制表永不参与切表。失败只 drop 影子表并记 `failed`，绝不带病切表。
3. **切换必须写 `wowdb_sys_sync_runs`**（`sync_version`、`target_env`、`status`、`dbc_fingerprint`、`stats_json`、`duration_ms`）并刷新 Redis 版本键；多实体逐实体各写一行。`started_at` / `finished_at` 必须用 `UTC_TIMESTAMP(3)` 写入（`DATETIME` 无时区，`NOW()` 会随库端 session time_zone 漂移），连接池 `timezone: 'Z'`。
4. **可见性软标记**：数据全量入库，噪音靠 `cu_flags` 屏蔽，禁止物理删除行。
5. **共享表跨 scope 必须 carry-over**：`wowdb_search_index` 同属 item / npc scope，单独重建一个实体时另一个实体的检索行从线上表原样带入影子表并由守卫核对行数；新实体接入 `search_index` 时沿用 `loaders/search-carry-over.ts`，不得让任一管道清空他人行。
6. **真相源在 DBC 的名称由同步器入库**（生物类型 / 家族中文名写 `detail_json`），不在 `packages/shared` 硬编码；`creature.IconName` 是 gossip 光标不是头像，NPC 头像只取 `CreatureDisplayInfo.PortraitTextureName` → `CreatureFamily.IconFile`。
7. 解析器改动必须同步更新黄金样本（`tests/fixtures/`）与回归用例。
8. **`wowdb_loot_index` 的 `source_id` 语义随 `loot_type` 变化**：`creature` → `creature_template.entry`；`disenchant` → `item_template.DisenchantID`（即 `disenchant_loot_template.Entry`），由物品管道 `buildDisenchantLoot` 写入，不产生 `item_sources` 行；分解材料的 `source_mask` 与掉落来源**按位或**叠加（同一材料既可能掉落也可能分解获得），禁止覆盖写。
9. 日志统一 `pino`；仅 `src/cli.ts` 允许 `console`。

## 5. 测试规范

- `parsers/` 纯函数单测**就近放置**（`src/parsers/*.test.ts`），表驱动 `it.each`，用例描述「当 <前置条件> 时应 <预期结果>」。
- 依赖数据库 / DBC 文件的验证放 `tests/*.integration.test.ts`，需先 `make dev-up`。
- 黄金样本（掉落、法术、坐标、任务 DAG、可见性）变更必须随解析逻辑同提交。

## 6. 任务完成后检查清单

1. `pnpm --filter @acore-wowdb/sync typecheck`
2. `pnpm --filter @acore-wowdb/sync test`
3. 新增/修改表结构时同步 `packages/db`（DDL + `schema.ts` + `tables.ts`）与 `docs/arch/02`
4. 确认未引入对源库的写操作，且未把同步器代码带进生产镜像（`docker/Dockerfile` 仅构建 shared/db/web/embed/server）
