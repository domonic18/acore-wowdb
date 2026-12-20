# @acore-wowdb/server — Claude Code AI 上下文

> 本目录规则是对仓库根 [CLAUDE.md](../../CLAUDE.md) 的补充，通用规则以根文件为准。

## 1. 定位 / 技术栈

- **定位**：唯一在线服务进程——REST 查询 API、Tooltip API、只读 MCP、静态 SPA 托管与 AoWoW 兼容重定向；监听 `HOST=0.0.0.0:9000`，以腾讯云 SCF 容器镜像函数形态运行。
- **技术栈**：Node.js 22 + Express 5 + TypeScript 5.9（NodeNext ESM）+ Kysely + pg（派生库 PostgreSQL 16）+ ioredis + zod 4 + pino + helmet + cors；测试 Vitest + Supertest。

## 2. 开发命令

```bash
pnpm --filter @acore-wowdb/server dev         # tsx watch 热重载
pnpm --filter @acore-wowdb/server build       # tsc 产出 dist/
pnpm --filter @acore-wowdb/server start       # node dist/server.js
pnpm --filter @acore-wowdb/server typecheck   # 含 tests/ 与 vitest.config.ts
pnpm --filter @acore-wowdb/server test        # vitest run
pnpm --filter @acore-wowdb/server mcp:token -- list   # 令牌 CLI（或 make mcp-token ARGS="list"）
pnpm --filter @acore-wowdb/server run config -- list      # 系统配置 CLI（或 make config ARGS="list"）
```

## 3. 目录结构约定（六层单向架构）

```
src/
├── config/        # env.ts（Zod fail-fast，唯一 process.env 读取点，含 CSP assetOrigin；派生库连接串 WOWDB_PG_URL 经 parsePgUrl 解析为 pgConn）
├── db/            # kysely.ts（pg 连接池：`WOWDB_PG_POOL_MAX` 默认 5、空闲回收 `WOWDB_PG_POOL_IDLE_MS` 默认 5s + int8 / numeric → number 解析器，惰性建连）、redis.ts（ioredis 连接）、redis-key.ts（redisKey(suffix) = env.REDIS_KEY_PREFIX + suffix，统一键命名空间）
├── errors/        # AppError 体系（code → HTTP 状态码 / JSON-RPC 错误码唯一映射）+ `bodyParserErrorToAppError`（body-parser 原始错误 → AppError，REST `errorHandler` 与 MCP `normalizeError` 共用；两者的兜底文案「服务器内部错误」/「服务内部错误」各自保留）
├── middleware/    # request-id、pino-http 日志、error-handler、rate-limit（分域 IP 固定窗口 60s 兜底，Redis fail-open，超限 429 RATE_LIMITED + retryAfterSec）、traffic（响应完成后 Redis 计数，见 §4.11）
├── repositories/  # Kysely 参数化查询与 DTO 映射（item / npc / loot / search / tooltip / site / zone / object / vendor / quest / spell / spell-relation / recipe / mount / item-set / achievement / faction / skill / event / title / currency / model / preview / mcp-audit / mcp-token / system-config）+ `sql-helpers.ts`（JSON 列解析 + `paginateQuery` / `keywordCondition` / `visibleOnly` / `sideCondition` 共享构造器）+ 就近单测；列表过滤参数与 spawn 投影见 §4.8
├── services/      # 领域服务 + 版本化 Redis 缓存 + 动态 Tooltip 拼装（LRU ≤500，含 quest 分支）+ 站点元信息（site，数据侧失败静默降级）+ 搜索联想 / 总览（search）+ 区域 / 物体（zone / object）+ 商人读路径（`/npcs/:id/sells`、`/items/:id/vendors|contained-in` 分别挂 npc / item service）+ 任务（quest：列表 / 分类 / 详情与实体反链 `/items|npcs|objects/:id/quests`）+ 法术（spell：列表 / 详情 / 关联 / 坐骑列表 / 训练师法术 / 物品法术槽 / 配方）+ 字典（dict：套装列表 / 详情与 `/items/:id/item-set`、成就列表 / 详情 / 分类树、阵营 / 专业 / 事件 / 头衔 / 货币列表与详情，专业 / 货币分类聚合）+ 3D 模型（model：`getEntityModel(kind, displayId)` 读 `wowdb_models`，NPC / 物品详情服务按 `displayId` 合并内嵌 `model`，缓存键 `model:${kind}:${displayId}`）+ 生态预览图（preview：`getEntityPreviews(kind, id)` 读 `wowdb_previews`，物品 / NPC / 法术详情服务合并内嵌 `previews`，缓存键 `previews:${kind}:${id}`）+ 访问统计（traffic：请求分类 / Redis 小时桶与日 UV 写入 / 令牌鉴权 / 契约 v1 导出，见 §4.11）+ 运行期系统配置（system-config：`wowdb_sys_config` 表优先、env 回落、30s 进程内快照、密钥仅存 SHA-256，见 §4.1）+ 公共层 `crypto-helpers.ts`（`sha256Hex` / `sha256HexMatches` 等长恒定时间比对、畸形哈希判否不抛错 / `extractBearerToken` 由调用方显式声明 scheme 是否大小写敏感：MCP 闸门不敏感、流量导出敏感）+ 就近单测
├── routes/        # Express 薄路由：/healthz、/api/v1/{site,items,npcs,zones,objects,quests,spells,mounts,item-sets,achievements,factions,skills,events,titles,currencies,search,tooltip}、/api/mcp（自带 64 KiB 原始体解析与路由级 JSON-RPC 错误出口，挂载在全局 express.json 之前）、/api/internal/traffic（运营导出，Bearer 令牌，见 §4.11）、compat（AoWoW 兼容重定向，挂载在静态 SPA 之前）+ 就近 mock 单测（healthz / site / compat / internal-traffic 的 *.route.test.ts，vi.mock 掉 DB / Redis）
├── mcp/           # 无状态 Streamable HTTP MCP：gate.ts（五重安全闸门：JSON-RPC 体解析 / IP 限流 / 令牌恒定时间鉴权 / 工具白名单 · scope · allowedTools · Zod 预校验 / 令牌 QPS + 日配额）、handler.ts（每请求新建 McpServer + StreamableHTTPServerTransport，同步审计）、tools.ts（18 个只读工具注册表，只调用 services/）、error.ts、context.ts、tool-schemas.ts
├── cli/           # MCP 令牌生命周期 CLI（create/list/rotate/revoke/stats/cleanup，`make mcp-token ARGS="..."`）+ 系统配置 CLI（config.ts：list/set/unset/set-traffic-token，`make config ARGS="..."`）+ 公共层 `argv.ts`（`createArgvParser(valueFlags, booleanFlags)`：首个位置参数为命令，`--key value` / `--key=value` 取值，`json / help / h` 内置、自有布尔开关进 `flags`）与 `io.ts`（`printTable` / `writeJson` / `classifyError` / `processIo` / `runCliEntry` 入口守卫：仅直接执行时运行并关连接池）
├── app.ts         # Express 组装工厂（不 listen，含 Helmet CSP：`img-src` + `connect-src` 放行资产域，与静态 SPA 托管）
└── server.ts      # 进程入口：listen + SIGTERM 优雅退出
tests/
├── fixtures/      # Tooltip 载荷黄金样本（tooltip-payload-cases.json）
└── *.integration.test.ts     # 真实 <库名>_test + Redis 集成测试（独立 vitest.integration.config.ts，该配置把 .env 连接串的库名重定向到 <基名>_test（基名 = 连接串库名去掉末尾 _test），各文件 beforeAll 另有 pgConn.database 以 _test 结尾的守卫；文件串行，共用同一测试库与 Redis 前缀；各文件 beforeAll 自行清库并 seed 所需实体——重建实体表时必须连带清空 `wowdb_search_index` / `wowdb_spawns`，否则会给全站搜索断言与 sync 集成测试的质量守卫留下悬空行；`dicts-api` 覆盖套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币与 `/items/:id/item-set`）
```

> 零 DB 的路由单测（healthz / site / compat / internal-traffic）已就近落 `src/routes/*.route.test.ts`，`tests/` 只留真实库集成测试与黄金样本。

**依赖方向（强制，ESLint 静态阻断）**：

- `routes/` 与 `mcp/` **禁止直连 `repositories/` 或 `db/`**，必须经 `services/`——保证 Web、Tooltip、MCP 三条出口口径 100% 同源。
- 禁止依赖 `apps/sync` / `apps/web` / `apps/embed`；仅可依赖 `@acore-wowdb/shared` 与 `@acore-wowdb/db`。

## 4. 编码规范

### 命名约定

| 类型        | 规范                                                  | 示例               |
| ----------- | ----------------------------------------------------- | ------------------ |
| 路由文件    | `<domain>.route.ts`                                   | `healthz.route.ts` |
| 仓储 / 服务 | `<domain>.repo.ts` / `<domain>.service.ts`            | `item.repo.ts`     |
| 错误码      | `UPPER_SNAKE_CASE`                                    | `RATE_LIMITED`     |
| DTO 字段    | `camelCase`（仓储层负责 snake_case → camelCase 映射） | `itemLevel`        |

### 架构强制项（违反视为事故级）

1. **配置单一入口**：只有 `src/config/env.ts` 可读 `process.env`；其余模块一律 `import { env }`。但 6 项运行期配置以库表 `wowdb_sys_config` 为准（`system-config.service` 提供 `getSystemConfig()` / `peekSystemConfig()`，30s 进程内快照，DB 失败回落 env 或保留上次快照绝不抛错；无成功快照的冷实例只缓存回落值 2s 即重试，并经 `isSystemConfigDegraded()` 标记「降级」——靠库值判定功能开关的路径此时应报 503 而非「已关闭」；`public_base_url` / `cors_allowed_origins` / `mcp_ip_rpm` / `mcp_audit_timeout_ms` / `traffic_export_token_hash` / `traffic_track_enabled`，写入走 `make config ARGS="set|unset|set-traffic-token"`，改库后 ≤30s 热生效；`traffic_export_token_hash` 只存 SHA-256，明文不落库；测试改 `env` 后需 `resetSystemConfigCache()`）。
2. **SQL 100% 经 Kysely 参数化**，禁止字符串拼接 SQL；连接池 `max` 默认 5（`WOWDB_PG_POOL_MAX`）、空闲回收默认 5s（`WOWDB_PG_POOL_IDLE_MS`，须远小于配置快照刷新周期 30s：空闲 ≥30s 会让每个存活实例长期占住 1 条连接，SCF 按流量扩容即耗尽派生库连接槽——生产 `max_connections` 20 − 3 预留 = 17），并对 int8 / numeric 注册 `pg.types.setTypeParser` 转 number（与 `packages/db` 类型映射一致）。时间列一律 `timestamptz(3)`：写入侧用 `now()` 或参数化 Date，不依赖会话时区；jsonb 列写入传 JSON 文本（`JSON.stringify`），读取由 pg 解析为对象（解析入口统一 `parseJsonColumn` / `parseJsonLoose`，兼容字符串形式）；布尔列（`is_boss` / `is_daily` / `is_repeatable` / `is_mount` / `disabled` / `is_quest_required` / `is_ok`）读写都是原生 boolean，对外 DTO 契约不变。大小写不敏感的名称匹配一律 `ILIKE`（PG 的 `LIKE` 区分大小写，`escapeLike` 的 `\` 转义在 PG 同样是默认转义符）。
3. **连接惰性建立**：`getDb()` / `getRedis()` 首次调用才建连，保障 SCF 冷启动与 `/healthz` 亚毫秒返回。
4. **`app.ts` 与 `server.ts` 严格分离**：测试只用 `createApp()`，绝不监听端口。
5. **统一错误出口**：业务抛 `AppError`，兜底走 `errorHandler`；禁止把堆栈或连接串返回给客户端。
6. **日志只用 pino**（`console` 在 `src/**` 被 ESLint 拦截，仅 `src/cli/**` 例外）；令牌、Cookie、连接串永不落日志。
7. **SCF 运行期约束**：无状态、不写本地磁盘（`/tmp` 除外）、`SIGTERM` 排空后退出；MCP 审计落盘必须带超时保护。
8. **跨实体读表不另建副本**：掉落 / 来源类数据一律读对应同步管道产出的表——NPC 掉落 `/npcs/:id/drops` 用 `loot.repo.findLootDrops(lootType, sourceId, pagination)` 读 `wowdb_loot_index` join `wowdb_items`（`loot_type='creature'`，`source_id` = creature entry）；分解产物 `/items/:id/disenchant` 用 `loot_type='disenchant'`（`source_id` = `item_template.DisenchantID`）；物体掉落 `/objects/:id/loot` 用 `loot_type='gameobject'`；包含于 `/items/:id/contained-in` 用 `loot_type='item'`（`source_id` = 容器物品）；商人 `/npcs/:id/sells` 与 `/items/:id/vendors` 读 `wowdb_vendors ⋈ wowdb_item_extended_costs`。区域生物 / 物体子列表按 `wowdb_spawns.zone_id` 聚合（`findZoneWithDescendantIds` 含最多 3 层子区域）。任务系列 / 目标 / 奖励 / 发布者读 `wowdb_quests` + `wowdb_quest_relations`（`relation_type` 语义见 `apps/sync/CLAUDE.md` §4.12），实体反链 `/items|npcs|objects/:id/quests` 读 `wowdb_quest_relations` join `wowdb_quests`；任务列表同样过滤 `CU_FLAGS.EXCLUDE_FOR_LISTVIEW`，详情额外返回 `excluded`（前端据此打「内部 / 不可接」徽章）与 `serverDisabled`（`CU_FLAGS.SERVER_DISABLED`，核心 `disables` 命中，前端打「已禁用」并取代内部徽章）。法术域：`/spells/:id` 读 `wowdb_spells`（`detail_json` 经 `spellDetailJsonSchema` parse，效果 / 材料联表补名），`/spells/:id/related` 读 `wowdb_spell_relations`（`item_trigger / item_teach / teach / trigger` 正向，`teach / trigger` 反向，`npc_cast` 读 NPC，`talent` 读 `wowdb_talents ⋈ wowdb_talent_tabs`）并聚合 `wowdb_trainers ⋈ wowdb_creatures`；`/npcs/:id/trains` 读 `wowdb_trainers`（`trainer_type / requirement / greeting_zh` 取首行）；`/items/:id/recipes` 读 `wowdb_recipes` + `wowdb_recipe_reagents`，`/items/:id/spells` 读 `wowdb_spell_relations`（`item_trigger / item_teach`）；`/mounts` = `wowdb_mounts ⋈ wowdb_items ⋈ wowdb_creatures`（side 由缰绳物品 `allowable_race_mask` 推导）；法术 / 坐骑列表默认过滤 `EXCLUDE_FOR_LISTVIEW`。字典域（按域分 `item-set / achievement / faction / skill / event / title / currency` 七个 repo + `dict.service` / `dict.route`；法术域同法拆 `spell / spell-relation / recipe / mount` 四个 repo，详情 / 关联 / 配方 / 训练师等 DTO 拼装函数 `assemble*` 一律在 repo 内、service 只做缓存与跨服务编排）：`/item-sets`、`/item-sets/:id` 读 `wowdb_item_sets`（`items_json` / `bonuses_json` 经 `itemSetItemsJsonSchema` / `itemSetBonusesJsonSchema` parse，职业筛选按 `class_mask & (1 << (class - 1))`）；`/items/:id/item-set` 先取物品行 `item_set_id`，为空时按 `items_json->'pieces' @> '[{"itemId": …}]'::jsonb`（jsonb 包含匹配）兜底反查；`/achievements` 列表过滤 `wowdb_achievements.cu_flags`，分类筛选含子分类（`category_id` 或 `parent_category_id` 命中），`/achievements/categories` 沿 `wowdb_achievement_categories.parent_id` 把可见成就数累加到根分类，`/achievements/:id` 附 `wowdb_achievement_criteria`（按 `order_index`）与 `prev_achievement_id` 前置成就引用；阵营表无 `cu_flags` 列，`/factions` 列表屏蔽标记在 `wowdb_search_index`（`NOT EXISTS` 过滤 `entity_type='faction'` 且 `cu_flags<>0`），列表与详情均带父阵营名（`wowdb_factions` 自联结取 `parent_name_zh/en`），被屏蔽的详情仍可直达并附 `factionDetailJsonSchema`；`/skills` 读 `wowdb_skill_lines`（含 `category_name_zh/en`）；`/skills/categories` 与 `/currencies/categories` 按 `category_id` 聚合可见行数（未归类归到 `id=0`，经 `categoryCountListSchema`）；`/events` / `/titles` / `/currencies` 读各自字典表，`detail_json` / `source_json` 经对应 Schema parse。NPC / 法术等管道不重建 loot_index。`detail_json` 入领域层前必须经 `@acore-wowdb/shared` 对应 Schema parse；列表默认过滤 `CU_FLAGS.EXCLUDE_FOR_LISTVIEW`（含弃用物品 `item_template.Flags & 0x10` 与核心 `disables` 任务，二者由同步器叠 `SERVER_DISABLED | EXCLUDE_FOR_LISTVIEW`，列表 / 搜索 / 联想一律不出，详情直达仍返回 `cuFlags` 供前端打「已禁用」），`UNAVAILABLE` 仍可直达详情。区域 DTO 带 `disabled`（`wowdb_zones.disabled`），详情的 `detail.disabled`（来源 `disables` / `keepout`、难度位、备注）经 Schema 透传，**区域列表不过滤禁用行**。区域名 DTO 一律同时带 `zoneNameZh / zoneNameEn`（left join `wowdb_zones`），由 Web 侧 `useEntityName` 决定展示语言。**列表过滤参数（菜单对齐 nfuwow，契约在 shared）**：物品 `subclass` 接受 CSV（`whereIn item_subclass`，单值兼容）、`glyphType=1|2` 经 `EXISTS wowdb_glyphs g ON g.item_id = item.id AND g.glyph_type = glyphType - 1`（同一物品多行用 EXISTS，不 join 放大）；区域 `mapId`（`map_id =`，大陆菜单配 `topOnly`）；物体 `reqSkillId`（`req_skill_id =`，0 = 无开启技能）；法术 `skillLineId` 接受 CSV、`glyphType` 时 `EXISTS wowdb_glyphs g ON g.spell_id = spell.id AND g.glyph_type = ?` 且 `class` 改按 `g.class_mask` 位与过滤（雕文法术自身 `class_mask = 0` / `skill_line_id = 0`）；阵营 `parentFactionId`。**地图投影字段**：`npcSpawnSchema` / `objectSpawnSchema` 带 `areaX / areaY`（`wowdb_spawns.area_x / area_y`，0~100 百分比，缺失 null），仓储映射必须透传，供 Web `ZoneMap` 定位 pin——服务端不再需要向客户端暴露世界坐标语义；`zoneDetailJsonSchema` 的 `worldMapAreaIds / bounds / floorBounds` 与任务 `detail_json.poi[].points[].areaX / areaY` 由同步器写入，服务端只经 Schema parse 透传。3D 模型域：物品 / NPC 详情内嵌 `model`（`entityModelSchema`，无模型为 null），由服务层调用 `model.service.getEntityModel(kind, displayId)` 合并（不增公开模型端点，也不复用仓储映射）。生态预览图域：物品 / NPC / 法术详情内嵌 `previews`（`entityPreviewsSchema`，无预览图为空数组），由服务层调用 `preview.service.getEntityPreviews(kind, id)` 读 `wowdb_previews`（缓存键 `previews:${kind}:${id}`）合并，仓储映射给出 `previews: []` 占位。`/api/v1/site.stats` 只含物品 / NPC / 区域 / 物体 / 任务 / 法术 / 坐骑计数（声音域已全站下线，遗留的四张 `wowdb_sounds*` 表已随 PG 基线重铺删除）。**全站搜索口径（`search.repo.ts`，列表 / 联想 / 总览 / MCP 共用 `buildKeywordPlan`）**：纯数字关键词 → `entity_id = … OR name_zh ILIKE … OR name_en ILIKE …`；纯中文且每段 ≥ 2 字 → 每个 token 一组 `(name_zh LIKE '%t%' OR sub_text_zh LIKE '%t%')`、token 间 AND（走全文 GIN `ft_search_index_*`：pg_bigm，或 migrate 降级出的 pg_trgm（2 字词退化为顺序扫描），缺失时顺序扫描；单字用不上 2-gram）；其余（拉丁 / 混合 / 单字）→ `name_zh / name_en / sub_text_zh ILIKE '%kw%'`（无索引，顺序扫描可接受）；相关度 CASE 用 ILIKE（精确 0 > 前缀 1 > 包含）；联想前缀分两次查询写成 `lower(name_xx) LIKE 'abc%'` 以命中表达式索引 `idx_search_index_name_*`（ILIKE 用不上 B-tree 前缀索引）。
9. **AoWoW 兼容重定向只认根路径 GET/HEAD**（`routes/compat.route.ts`，挂载在静态 SPA 之前）：参数非法（非正整数、物品大类超出 0–16、重复参数）时 `next()` 放行到 SPA，不做猜测性跳转；`embed` / `locale` 透传；新实体上线时在 `ENTITY_PARAMS`（AoWoW 详情参数名 → `EntityType`，目标路径由 shared `entityDetailSegment` 生成、原始 id 串原样透传）/ `LIST_PARAMS`（AoWoW 列表参数名 → `EntityType`，目标路径由 shared `entityListPath` 生成；只有 `items` 的值在合法时透传为 `?class=`）追加（已覆盖全部 14 种实体：item / npc / object / zone / quest / spell / itemset / achievement / faction / skill / event / title / currency 与 items / npcs / objects / zones / quests / spells / itemsets / achievements / factions / skills / events / titles / currencies；坐骑没有 AoWoW 参数），禁止在 SPA 侧用前端路由模拟重定向。站点路径的唯一出口是 shared（`buildEntityUrl(baseUrl, entityType, id)` / `entityDetailSegment` / `entityListPath`，tooltip / MCP / compat 同源，坐骑详情落 `/spell/:id`），服务端不得再手写 `/item/${id}` 模板或复制路由段表。
10. **MCP 端点约定**（`routes/mcp.route.ts` + `mcp/` + `services/mcp-*.service.ts`）：
    - 传输：单端点 `POST /api/mcp`，无状态 Streamable HTTP JSON 响应（每请求新建 `McpServer` + `StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })`，不发 `mcp-session-id`）；非 POST → 405 `METHOD_NOT_ALLOWED`；路由自带 `express.raw({ type: () => true, limit: '64kb' })` 与路由级错误出口，**必须挂载在全局 `express.json` 之前**；强制 `Cache-Control: no-store`；只接受 `Content-Type: application/json`；客户端 `Accept` 需含 `application/json` 与 `text/event-stream`（SDK 校验）。
    - 五重安全闸门固定顺序（`mcp/gate.ts`）：① JSON-RPC 体解析与结构校验（非法 → 400 `INVALID_JSON` / `BAD_REQUEST`，超大 → 413 `PAYLOAD_TOO_LARGE`）→ ② 分域 IP 限流（`middleware/rate-limit.ts`，`domain='mcp'`，`rpm` 取 `peekSystemConfig().mcpIpRpm`（`mcp_ip_rpm` 默认 120 rpm，由前置 `trafficTracker` 预热快照），Redis fail-open）→ ③ Bearer 恒定时间鉴权（`extractBearerToken` 大小写不敏感取明文，仅格式合法明文查库，SHA-256 后 `sha256HexMatches` 比对哈希；缺失 / 格式错误 / 已吊销 / 已过期 / 不匹配统一 401「令牌无效。」）→ ④ 工具白名单 + `scope`（`read_full` 工具与 `search_database.includeHidden` 仅 `read_full`）+ 令牌 `allowedTools` + Zod 入参预校验（未知 / 越权 → 403 `FORBIDDEN`，参数不合法 → 400 `INVALID_PARAMS` 附 issues，形态由 `mcp/error.ts` 的 `formatZodIssues` 单点定义、与工具执行期同款）→ ⑤ 仅 `tools/call` 消耗令牌 QPS / 日配额（Redis fail-closed，不可用 → 503 `RATE_LIMIT_UNAVAILABLE`；超限 → 429 `RATE_LIMITED` + `retryAfterSec` / `Retry-After`，日界按北京时间 UTC+8）。
    - 工具：`mcp/tools.ts` 注册表 18 个只读工具，只调用 `services/`（与 REST/Tooltip 同源；分页列表统一经 `pagedOutput`（`hasMore = page × pageSize < total`，与 get_* 截断视图的 `total > items.length` 语义不同，勿混用），物品获取途径经 `sourcesOutput`，loot_type → 源实体映射只在 `loot.service.LOOT_SOURCE_ENTITY` 一处；仓储层产出一律 camelCase DTO（如 `LootTableDrop` / `RecipeSearchItem`），`mcp/` 不得再手工转 snake_case 行）；`tools/list` 按令牌可见性隐藏 `read_full` 工具（`read_public` 17 个、`read_full` 18 个）；业务未命中返回工具结果 `{ isError: true, content: [{ type: 'text', text: '<CODE>: <message>' }] }`，协议级错误走 JSON-RPC error envelope（`error.data.code` 为字符串错误码）。
    - 审计：`services/mcp-audit.service.ts` 同步 `await` 写 `wowdb_sys_mcp_audit`（超时取 `mcp_audit_timeout_ms` 默认 500ms；失败 / 超时降级 pino stdout JSON，绝不向调用方抛错）；入参摘要经 `summarizeArgs` 剔除敏感键并截断 255 字符；只在工具实际执行时写审计行（被闸门 ④ 拦截的调用不写）；留存 90 天，由 CLI `cleanup` 清理。
    - 令牌：`acwdb_mcp_` + 24 字节 base64url（32 字符），库中只存 SHA-256 哈希与掩码前缀；明文仅 `create` / `rotate` 输出一次；`last_used_at` 经 Redis `SET NX EX 300` 节流回写，Redis 不可用降级直接写库；生命周期全程走 CLI `make mcp-token ARGS="create|list|rotate|revoke|stats|cleanup ..."`（`src/cli/mcp-token.ts`，无 Web 后台）。
11. **访问统计导出（`middleware/traffic.ts` + `services/traffic.service.ts` + `routes/internal-traffic.route.ts`）**：面向 acore-portal 等外部看板的**通用只读导出**，与消费方零运行时依赖，两者可独立部署。
    - 采集：`trafficTracker` 挂在 cors 之后、所有路由之前（`traffic_track_enabled` 默认 true，false 整体旁路；取 `getSystemConfig()` 顺带刷新快照）；`/healthz` 与 `/api/internal/*` 不计数；响应 `finish` 后 fire-and-forget 写 Redis（失败只记 60s 节流的 warn，绝不影响响应）。分类 `classifyRequest`：`/api/mcp` → `mcp/*`、`/api/v1/tooltip/<type>/…` → `tooltip/<type>`、`/api/v1/<seg>` → `api/<seg>`、`/embed/` → `embed/*`、末段带扩展名 → `static/<ext>`、`/` → `page/home`、首段命中已知页面路由集 → `page/<seg>`（集合由 shared 的 `ENTITY_LIST_SEGMENTS` / `ENTITY_PATH_SEGMENTS` 派生 + home / compare / search / admin，`traffic.service.test.ts` 把每种实体的列表页与详情页绑定到 `page`）、其余 `other/*`；爬虫 = UA 命中正则或 UA 为空。Redis 键：小时哈希 `<prefix>traffic:h:<YYYYMMDDHH>`（字段 `kind|route|statusClass|bot`，HINCRBY）+ 日 HyperLogLog `<prefix>traffic:uv:<YYYY-MM-DD>:<kind>:<bot>`（PFADD `sha256(day|ip)` 的 base64，不存原始 IP），TTL 35 天；SCF 多实例依赖 Redis 汇总，禁止进程内计数。
    - 导出：`GET /api/internal/traffic?from&to`，Bearer 与 `traffic_export_token_hash`（只存 SHA-256）的恒定时间比对（scheme 大小写敏感，与 MCP 闸门不同）；**哈希为空 = 功能关闭 → `next()` 落到 `/api` 通用 404**（不暴露端点存在；但冷实例读库失败、配置处于降级态时 → 503 `SERVICE_UNAVAILABLE` + `Cache-Control: no-store`，不冒充「已关闭」——消费方 portal 对 404 不重试直接告警、对 5xx 自动重试一次），错误令牌 401 + `Cache-Control: no-store`；区间按整点取 floor、左闭右开，`to <= from` → 400，跨度 > 7 天 → 422 `UNPROCESSABLE_ENTITY`，缺省最近 24 个完整小时；Redis 不可用 → 503 `SERVICE_UNAVAILABLE`。载荷走 `@acore-wowdb/shared` 的 `trafficExportSchema`（契约 v1：`hours[]` 每桶 `partial` 标记当前小时、`days[]` 为按日 × kind × bot 的 UV），改字段先改 shared 契约。

## 5. 测试规范

- 单测**就近放 `src/**/*.test.ts`**（routes 的 `*.route.test.ts` 可 `vi.mock` 掉 DB / Redis，零网络零库）；集成测试放 `tests/*.integration.test.ts`，用 Supertest 打 `createApp()`，零端口占用、**禁止 mock 数据库**。
- 单测所需环境变量统一在 `vitest.config.ts` 的 `test.env` 注入（`env.ts` 模块加载即校验）；集成测试的连接串来自 `.env` 的 `WOWDB_PG_URL`（`vitest.integration.config.ts` 载入并把库名重定向到 `<基名>_test`）。
- 每个对外端点至少覆盖：正常返回、参数非法、未知路由三类路径。

## 6. 任务完成后检查清单

1. `pnpm --filter @acore-wowdb/server typecheck`
2. `pnpm --filter @acore-wowdb/server test`
3. 新增配置项时同步 `.env.example`（含用途、默认值与代码落点）与 `docker/docker-compose*.yml`；运行期开关优先入 `wowdb_sys_config`（补 `system-config.service.ts` 键表 + `cli/config.ts` 用法 + 单测），不要往 SCF 环境变量堆
4. 新增端点时确认未绕过 `services/` 层，且错误码已在 `errors/` 登记
