# @acore-wowdb/server — Claude Code AI 上下文

> 本目录规则是对仓库根 [CLAUDE.md](../../CLAUDE.md) 的补充，通用规则以根文件为准。

## 1. 定位 / 技术栈

- **定位**：唯一在线服务进程——REST 查询 API、Tooltip API、只读 MCP、静态 SPA 托管与 AoWoW 兼容重定向；监听 `HOST=0.0.0.0:9000`，以腾讯云 SCF 容器镜像函数形态运行。
- **技术栈**：Node.js 22 + Express 5 + TypeScript 5.9（NodeNext ESM）+ Kysely + mysql2 + ioredis + zod 4 + pino + helmet + cors；测试 Vitest + Supertest。

## 2. 开发命令

```bash
pnpm --filter @acore-wowdb/server dev         # tsx watch 热重载
pnpm --filter @acore-wowdb/server build       # tsc 产出 dist/
pnpm --filter @acore-wowdb/server start       # node dist/server.js
pnpm --filter @acore-wowdb/server typecheck   # 含 tests/ 与 vitest.config.ts
pnpm --filter @acore-wowdb/server test        # vitest run
pnpm --filter @acore-wowdb/server mcp:token -- list   # 令牌 CLI（或 make mcp-token ARGS="list"）
```

## 3. 目录结构约定（六层单向架构）

```
src/
├── config/        # env.ts（Zod fail-fast，唯一 process.env 读取点，含 CSP assetOrigin）
├── db/            # kysely.ts（mysql2 连接池，惰性建连）、redis.ts
├── errors/        # AppError 体系（code → HTTP 状态码 / JSON-RPC 错误码唯一映射）
├── middleware/    # request-id、pino-http 日志、error-handler（后续：rate-limit）
├── repositories/  # Kysely 参数化查询与 DTO 映射（item / npc / loot / search / tooltip / site / zone / object / vendor / quest / spell / dict / model / preview）+ 就近单测；列表过滤参数与 spawn 投影见 §4.8
├── services/      # 领域服务 + 版本化 Redis 缓存 + 动态 Tooltip 拼装（LRU ≤500，含 quest 分支）+ 站点元信息（site，数据侧失败静默降级）+ 搜索联想 / 总览（search）+ 区域 / 物体（zone / object）+ 商人读路径（`/npcs/:id/sells`、`/items/:id/vendors|contained-in` 分别挂 npc / item service）+ 任务（quest：列表 / 分类 / 详情与实体反链 `/items|npcs|objects/:id/quests`）+ 法术（spell：列表 / 详情 / 关联 / 坐骑列表 / 训练师法术 / 物品法术槽 / 配方）+ 字典（dict：套装列表 / 详情与 `/items/:id/item-set`、成就列表 / 详情 / 分类树、阵营 / 专业 / 事件 / 头衔 / 货币列表与详情，专业 / 货币分类聚合）+ 3D 模型（model：`getEntityModel(kind, displayId)` 读 `wowdb_models`，NPC / 物品详情服务按 `displayId` 合并内嵌 `model`，缓存键 `model:${kind}:${displayId}`）+ 生态预览图（preview：`getEntityPreviews(kind, id)` 读 `wowdb_previews`，物品 / NPC / 法术详情服务合并内嵌 `previews`，缓存键 `previews:${kind}:${id}`）+ 就近单测
├── routes/        # Express 薄路由：/healthz、/api/v1/{site,items,npcs,zones,objects,quests,spells,mounts,item-sets,achievements,factions,skills,events,titles,currencies,search,tooltip}、compat（AoWoW 兼容重定向，挂载在静态 SPA 之前）
├── cli/           # MCP 令牌生命周期 CLI（create/list/rotate/revoke/stats，M1a 后续）
├── app.ts         # Express 组装工厂（不 listen，含 Helmet CSP：`img-src` + `connect-src` 放行资产域，与静态 SPA 托管）
└── server.ts      # 进程入口：listen + SIGTERM 优雅退出
tests/
├── fixtures/      # Tooltip 载荷黄金样本（tooltip-payload-cases.json）
├── healthz.test.ts           # 无 DB 轻量端点测试
├── site.test.ts              # 站点元信息降级路径（vi.mock 掉 DB / Redis，仍返回构建三元组）
├── compat.test.ts            # AoWoW 兼容重定向：/?item= /?npc= /?object= /?zone= /?quest= /?spell= /?itemset= /?achievement= /?faction= /?skill= /?event= /?title= /?currency= 与 /?items= /?npcs= /?objects= /?zones= /?quests= /?spells= /?itemsets= /?achievements= /?factions= /?skills= /?events= /?titles= /?currencies= → 301/302 与 Location，/?search= → 302，非法参数放行到 SPA
└── *.integration.test.ts     # 真实 acore_wowdb_test + Redis 集成测试（独立 vitest.integration.config.ts；文件串行，共用同一测试库与 Redis 前缀；各文件 beforeAll 自行清库并 seed 所需实体——重建实体表时必须连带清空 `wowdb_search_index` / `wowdb_spawns`，否则会给全站搜索断言与 sync 集成测试的质量守卫留下悬空行；`dicts-api` 覆盖套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币与 `/items/:id/item-set`）
```

**依赖方向（强制，ESLint 静态阻断）**：
- `routes/` 与 `mcp/` **禁止直连 `repositories/` 或 `db/`**，必须经 `services/`——保证 Web、Tooltip、MCP 三条出口口径 100% 同源。
- 禁止依赖 `apps/sync` / `apps/web` / `apps/embed`；仅可依赖 `@acore-wowdb/shared` 与 `@acore-wowdb/db`。

## 4. 编码规范

### 命名约定

| 类型 | 规范 | 示例 |
|------|------|------|
| 路由文件 | `<domain>.route.ts` | `healthz.route.ts` |
| 仓储 / 服务 | `<domain>.repo.ts` / `<domain>.service.ts` | `item.repo.ts` |
| 错误码 | `UPPER_SNAKE_CASE` | `RATE_LIMITED` |
| DTO 字段 | `camelCase`（仓储层负责 snake_case → camelCase 映射） | `itemLevel` |

### 架构强制项（违反视为事故级）

1. **配置单一入口**：只有 `src/config/env.ts` 可读 `process.env`；其余模块一律 `import { env }`。
2. **SQL 100% 经 Kysely 参数化**，禁止字符串拼接 SQL；连接池必须 `decimalNumbers: true`（与 `packages/db` 类型映射一致）、`connectionLimit: 5`、`timezone: 'Z'`（`DATETIME` 无时区，一律按 UTC 解释；写入侧用 `UTC_TIMESTAMP(3)`，禁止 `NOW()`）。
3. **连接惰性建立**：`getDb()` / `getRedis()` 首次调用才建连，保障 SCF 冷启动与 `/healthz` 亚毫秒返回。
4. **`app.ts` 与 `server.ts` 严格分离**：测试只用 `createApp()`，绝不监听端口。
5. **统一错误出口**：业务抛 `AppError`，兜底走 `errorHandler`；禁止把堆栈或连接串返回给客户端。
6. **日志只用 pino**（`console` 在 `src/**` 被 ESLint 拦截，仅 `src/cli/**` 例外）；令牌、Cookie、连接串永不落日志。
7. **SCF 运行期约束**：无状态、不写本地磁盘（`/tmp` 除外）、`SIGTERM` 排空后退出；MCP 审计落盘必须带超时保护。
8. **跨实体读表不另建副本**：掉落 / 来源类数据一律读对应同步管道产出的表——NPC 掉落 `/npcs/:id/drops` 用 `loot.repo.findLootDrops(lootType, sourceId, pagination)` 读 `wowdb_loot_index` join `wowdb_items`（`loot_type='creature'`，`source_id` = creature entry）；分解产物 `/items/:id/disenchant` 用 `loot_type='disenchant'`（`source_id` = `item_template.DisenchantID`）；物体掉落 `/objects/:id/loot` 用 `loot_type='gameobject'`；包含于 `/items/:id/contained-in` 用 `loot_type='item'`（`source_id` = 容器物品）；商人 `/npcs/:id/sells` 与 `/items/:id/vendors` 读 `wowdb_vendors ⋈ wowdb_item_extended_costs`。区域生物 / 物体子列表按 `wowdb_spawns.zone_id` 聚合（`findZoneWithDescendantIds` 含最多 3 层子区域）。任务系列 / 目标 / 奖励 / 发布者读 `wowdb_quests` + `wowdb_quest_relations`（`relation_type` 语义见 `apps/sync/CLAUDE.md` §4.12），实体反链 `/items|npcs|objects/:id/quests` 读 `wowdb_quest_relations` join `wowdb_quests`；任务列表同样过滤 `CU_FLAGS.EXCLUDE_FOR_LISTVIEW`，详情额外返回 `excluded`（前端据此打「内部 / 不可接」徽章）。法术域：`/spells/:id` 读 `wowdb_spells`（`detail_json` 经 `spellDetailJsonSchema` parse，效果 / 材料联表补名），`/spells/:id/related` 读 `wowdb_spell_relations`（`item_trigger / item_teach / teach / trigger` 正向，`teach / trigger` 反向，`npc_cast` 读 NPC，`talent` 读 `wowdb_talents ⋈ wowdb_talent_tabs`）并聚合 `wowdb_trainers ⋈ wowdb_creatures`；`/npcs/:id/trains` 读 `wowdb_trainers`（`trainer_type / requirement / greeting_zh` 取首行）；`/items/:id/recipes` 读 `wowdb_recipes` + `wowdb_recipe_reagents`，`/items/:id/spells` 读 `wowdb_spell_relations`（`item_trigger / item_teach`）；`/mounts` = `wowdb_mounts ⋈ wowdb_items ⋈ wowdb_creatures`（side 由缰绳物品 `allowable_race_mask` 推导）；法术 / 坐骑列表默认过滤 `EXCLUDE_FOR_LISTVIEW`。字典域（`dict.repo` / `dict.service` / `dict.route`）：`/item-sets`、`/item-sets/:id` 读 `wowdb_item_sets`（`items_json` / `bonuses_json` 经 `itemSetItemsJsonSchema` / `itemSetBonusesJsonSchema` parse，职业筛选按 `class_mask & (1 << (class - 1))`）；`/items/:id/item-set` 先取物品行 `item_set_id`，为空时按 `items_json->'$.pieces[*].itemId'` 用 `JSON_CONTAINS` 兜底反查（`JSON_CONTAINS` 的 path 参数不允许通配符，必须先 `->` 取数组）；`/achievements` 列表过滤 `wowdb_achievements.cu_flags`，分类筛选含子分类（`category_id` 或 `parent_category_id` 命中），`/achievements/categories` 沿 `wowdb_achievement_categories.parent_id` 把可见成就数累加到根分类，`/achievements/:id` 附 `wowdb_achievement_criteria`（按 `order_index`）与 `prev_achievement_id` 前置成就引用；阵营表无 `cu_flags` 列，`/factions` 列表屏蔽标记在 `wowdb_search_index`（`NOT EXISTS` 过滤 `entity_type='faction'` 且 `cu_flags<>0`），列表与详情均带父阵营名（`wowdb_factions` 自联结取 `parent_name_zh/en`），被屏蔽的详情仍可直达并附 `factionDetailJsonSchema`；`/skills` 读 `wowdb_skill_lines`（含 `category_name_zh/en`）；`/skills/categories` 与 `/currencies/categories` 按 `category_id` 聚合可见行数（未归类归到 `id=0`，经 `categoryCountListSchema`）；`/events` / `/titles` / `/currencies` 读各自字典表，`detail_json` / `source_json` 经对应 Schema parse。NPC / 法术等管道不重建 loot_index。`detail_json` 入领域层前必须经 `@acore-wowdb/shared` 对应 Schema parse；列表默认过滤 `CU_FLAGS.EXCLUDE_FOR_LISTVIEW`，`UNAVAILABLE` 仍可直达详情。区域名 DTO 一律同时带 `zoneNameZh / zoneNameEn`（left join `wowdb_zones`），由 Web 侧 `useEntityName` 决定展示语言。**列表过滤参数（菜单对齐 nfuwow，契约在 shared）**：物品 `subclass` 接受 CSV（`whereIn item_subclass`，单值兼容）、`glyphType=1|2` 经 `EXISTS wowdb_glyphs g ON g.item_id = item.id AND g.glyph_type = glyphType - 1`（同一物品多行用 EXISTS，不 join 放大）；区域 `mapId`（`map_id =`，大陆菜单配 `topOnly`）；物体 `reqSkillId`（`req_skill_id =`，0 = 无开启技能）；法术 `skillLineId` 接受 CSV、`glyphType` 时 `EXISTS wowdb_glyphs g ON g.spell_id = spell.id AND g.glyph_type = ?` 且 `class` 改按 `g.class_mask` 位与过滤（雕文法术自身 `class_mask = 0` / `skill_line_id = 0`）；阵营 `parentFactionId`。**地图投影字段**：`npcSpawnSchema` / `objectSpawnSchema` 带 `areaX / areaY`（`wowdb_spawns.area_x / area_y`，0~100 百分比，缺失 null），仓储映射必须透传，供 Web `ZoneMap` 定位 pin——服务端不再需要向客户端暴露世界坐标语义；`zoneDetailJsonSchema` 的 `worldMapAreaIds / bounds / floorBounds` 与任务 `detail_json.poi[].points[].areaX / areaY` 由同步器写入，服务端只经 Schema parse 透传。3D 模型域：物品 / NPC 详情内嵌 `model`（`entityModelSchema`，无模型为 null），由服务层调用 `model.service.getEntityModel(kind, displayId)` 合并（不增公开模型端点，也不复用仓储映射）。生态预览图域：物品 / NPC / 法术详情内嵌 `previews`（`entityPreviewsSchema`，无预览图为空数组），由服务层调用 `preview.service.getEntityPreviews(kind, id)` 读 `wowdb_previews`（缓存键 `previews:${kind}:${id}`）合并，仓储映射给出 `previews: []` 占位。`/api/v1/site.stats` 只含物品 / NPC / 区域 / 物体 / 任务 / 法术 / 坐骑计数（声音域已全站下线，`wowdb_sounds*` 四张表为不再写入的遗留表）。
9. **AoWoW 兼容重定向只认根路径 GET/HEAD**（`routes/compat.route.ts`，挂载在静态 SPA 之前）：参数非法（非正整数、物品大类超出 0–16、重复参数）时 `next()` 放行到 SPA，不做猜测性跳转；`embed` / `locale` 透传；新实体上线时在 `ENTITY_ROUTES` / `LIST_ROUTES` 追加（已覆盖全部 14 种实体：item / npc / object / zone / quest / spell / itemset / achievement / faction / skill / event / title / currency 与 items / npcs / objects / zones / quests / spells / itemsets / achievements / factions / skills / events / titles / currencies），禁止在 SPA 侧用前端路由模拟重定向。

## 5. 测试规范

- 集成测试放 `tests/*.test.ts`，用 Supertest 打 `createApp()`，零端口占用。
- 所需环境变量统一在 `vitest.config.ts` 的 `test.env` 注入（`env.ts` 模块加载即校验）。
- 每个对外端点至少覆盖：正常返回、参数非法、未知路由三类路径。

## 6. 任务完成后检查清单

1. `pnpm --filter @acore-wowdb/server typecheck`
2. `pnpm --filter @acore-wowdb/server test`
3. 新增配置项时同步 `.env.example`（含用途、默认值与代码落点）与 `docker/docker-compose*.yml`
4. 新增端点时确认未绕过 `services/` 层，且错误码已在 `errors/` 登记
