# @acore-wowdb/shared — Claude Code AI 上下文

> 本目录规则是对仓库根 [CLAUDE.md](../../CLAUDE.md) 的补充，通用规则以根文件为准。

## 1. 定位 / 技术栈

- **定位**：跨端共享的零框架契约层，承载 3.3.5a 常量、REST / Tooltip / MCP 的 Zod 契约与纯工具函数；**不放任何业务逻辑、I/O 与框架代码**。
- **技术栈**：TypeScript 5.9（NodeNext ESM）+ zod 4；构建产物 `dist/`（`tsc`）。

## 2. 开发命令

```bash
pnpm --filter @acore-wowdb/shared build      # tsc 产出 dist
pnpm --filter @acore-wowdb/shared typecheck  # 含就近单测的类型检查
pnpm --filter @acore-wowdb/shared test       # vitest run
```

## 3. 目录结构约定

```
src/
├── constants/   # 3.3.5a 位掩码、品质色、精英类型名/色、单位职业、NPC 职能位标签、实体类型、物品大类 / 子类 / 槽位、生物类型 / 家族、物体类型、区域类型 / 资料片 / 阵营等跨端常量与中英名表（game.ts）；法术学派 / 资源 / 分类 / 坐骑类型 / 效果 / 光环名表（spell.ts）；locale.ts（Locale / LOCALES / LocaleText）；redis.ts（`VERSION_KEY_SUFFIX` / `redisKeyPrefixForTarget(target)`，sync 与 server 共用的 Redis 键契约）
├── contracts/   # Zod Schema + z.infer DTO（REST / Tooltip / MCP 共用）：item / creature / zone / object / quest / spell / item-set / achievement / faction / skill / event / title / currency / model / preview / site / search / tooltip / mcp（令牌信息 / 工具名 / 作用域 / 审计记录 / 配额判定）/ traffic（访问统计导出契约 v1）/ common；列表 Query Schema 的多值参数用 `optionalIntCsv`（单值兼容）
├── utils/       # 纯函数（货币、时长、百分比、等级区间 formatLevelRange（format.ts）；物品 / NPC / 法术静态名取值与施法 / 消耗 / 距离文案（item.ts / creature.ts / spell.ts）、区域类型 / 资料片 / 物体类型 / 阵营 / 反应名（world.ts）、职业 / 种族位掩码标签（player.ts）、任务文本占位符渲染（quest-text.ts）、双语名表选择 pickNameTable（locale.ts）——取值函数均带必填 locale 参数）
├── blp.ts        # BLP2 解码器 `decodeBlp`（调色板 / DXT1·DXT3·DXT5 / BGRA → RGBA，`DecodedBlp`），零框架依赖：web `lib/m2/blp.ts` re-export + DataTexture 封装，sync `assets maps upload` 的地图瓦片解码共用
└── index.ts     # 唯一对外出口（export *）
```

**依赖方向（强制）**：仅允许依赖 `zod`；禁止引入 React、Express、Kysely、mysql2、ioredis 与任何 `node:*` 模块（ESLint 静态阻断，`tsconfig` 中 `types: []` 关闭 Node 全局类型）。

> `apps/web` 经构建产物 `dist/` 解析本包：改完 shared 必须先 `pnpm --filter @acore-wowdb/shared build`，否则 web 类型检查读到旧 `dist` 会报「无导出成员」。

## 4. 编码规范

### 命名约定

| 类型 | 规范 | 示例 |
|------|------|------|
| 文件 | `kebab-case.ts` | `tooltip.ts`、`game.ts` |
| 类型 / 接口 | `PascalCase` | `TooltipPayload` |
| Zod Schema | `camelCase` + `Schema` 后缀 | `tooltipPayloadSchema` |
| 常量 | `UPPER_SNAKE_CASE` | `CU_FLAGS`、`ENTITY_TYPES` |
| 函数 | `camelCase` | `formatMoney` |

### 架构强制项（违反视为事故级）

1. 契约变更必须同步 `apps/server` 与 `apps/web` / `apps/embed` 的消费方，禁止单边改字段。
2. 导出类型一律由 `z.infer` 推导，禁止手写与 Schema 重复的 interface。
3. 所有对外入参 Schema 必须带硬上限（分页 `pageSize ≤ 50`、字符串长度等），防止响应体与 LLM 上下文膨胀。
4. 纯函数不得读写文件、网络、环境变量或全局可变状态。
5. **客户端语义的静态表才进 `constants/`**（品质、精英类型、位掩码标签）；真相源在 DBC 的名称（生物类型 / 家族、地图 / 区域）一律由同步器解析入库（`detail_json` / 字典表），禁止在这里硬编码会漂移的副本。
6. 静态名表中英成对（`*_NAMES_ZH` / `*_NAMES_EN`），取值函数必须带必填 `locale: Locale` 参数、不得默认中文；品牌 / 导航等不入字典的随语言短文案用 `LocaleText`（`{ zh, en }`）承载。
7. **BLP 解码只有一份实现**（`src/blp.ts`）：`decodeBlp(buffer)` 对未知编码 / 越界输入返回 null（绝不抛错），消费方（web 3D 纹理、sync 地图瓦片）各自处理 null；禁止在 `apps/*` 再写第二份解码器。
8. **3D 模型契约**（`contracts/model.ts`）：`modelTextureSchema { slot: 0..31, key: 1..255 }`、`modelTexturesSchema` 最多 32 条、`entityModelSchema { m2Key, skinKey, textures }`；`itemDetailSchema` / `npcDetailSchema` 均内嵌 `model: entityModelSchema.nullable().default(null)`（无模型 / 资产缺失时为 null）；key 一律为不带扩展名的 COS 路径键，客户端拼 `.m2` / `.skin` / `.blp`。
9. **生态预览图契约**（`contracts/preview.ts`）：`entityPreviewSchema { key, mediaType ∈ image/png|gif|jpeg|webp, label }`、`entityPreviewsSchema` 最多 40 条；`itemDetailSchema` / `npcDetailSchema` / `spellDetailSchema` 均内嵌 `previews: entityPreviewsSchema.default([])`；key 为不带前导斜杠的 COS 路径键（`<source_kind>/<sha1(relative_path)[0:20]><ext>`），客户端拼 `${ASSET_BASE}/previews/${key}`；kind 联合类型 `PreviewEntityKind` = `item|npc|spell`、`PreviewSourceKind` = `mount|pet|npc`。
10. **地图投影契约**：`npcSpawnSchema` / `objectSpawnSchema` 带 `areaX / areaY`（0~100 百分比贴图坐标，缺失 null，永不以 0 代替）；`zoneDetailJsonSchema` 的 `floorCount`（唯一楼层数）/ `worldMapAreaIds` / `bounds` / `floorBounds` 与 `questPoiJsonSchema` 的 `zoneId` + 每点 `areaX / areaY` 由同步器写入、服务端只透传——客户端只认百分比坐标，不再向用户展示世界坐标。
11. **访问统计导出契约 v1**（`contracts/traffic.ts`）：`trafficExportSchema { version: 1, service, generatedAt, range { from, to }, hours[] { hour, partial, rows[] { kind, route ≤32, status 1..5, bot, pv } }, days[] { day 'YYYY-MM-DD', kind, route '*', bot, uv } }`，`TRAFFIC_EXPORT_MAX_SPAN_MS` = 7 天、`TRAFFIC_KINDS` = `page|api|tooltip|embed|mcp|static|other`。生产者是 `apps/server` 的 `GET /api/internal/traffic`，消费者是 `apps/web` 后台页与 acore-portal（外部仓库按此文档自行复制 zod 结构）；**`kind` 是 `string` 而非枚举——消费者必须容忍未知值**，新增 kind 不升 version，只有破坏性结构变更才升 `version`。
12. **站点路径唯一出口**（`constants/game.ts` + `contracts/common.ts`）：`ENTITY_PATH_SEGMENTS`（详情段，`/item`）与 `ENTITY_LIST_SEGMENTS`（列表段，`/items`）是 14 种实体路由段的唯一真相源；拼路径只允许经 `entityDetailPath(entityType, id)` / `entityDetailSegment(entityType)` / `entityListPath(entityType)` / `buildEntityUrl(baseUrl, entityType, id)`（参数类型在编译期收窄为 `EntityType`；坐骑 `mount` 没有独立详情页，复用 `spell` 段，但列表段 `mounts` 独立）。web 链接、server 的 MCP / Tooltip / compat 重定向（`ENTITY_PARAMS` / `LIST_PARAMS` 只登记 AoWoW 参数名 → `EntityType`）与访问统计的页面归类（`PAGE_ROUTES` 由两表派生）一律经这两张表，禁止再手写 `` `/item/${id}` `` 模板或复制路径表；改段 = 改路由，必须同提交同步 `apps/web/src/app/App.tsx`（`app-routes.test.ts` 契约测试把每个详情段绑定到一条 `/:id` 路由、每个列表段绑定到一条精确路由）。

13. **Redis 键契约**（`constants/redis.ts` + `contracts/site.ts`）：`VERSION_KEY_SUFFIX = 'version'` 与 `redisKeyPrefixForTarget(target)`（`wowdb:<target>:`）是缓存版本键与命名空间前缀的唯一真相源，`resolveSyncTargetEnv(appEnv)`（`production` 仅 `APP_ENV=production`，其余一律 `staging`）统一 server 站点目标环境与 sync 的 target；server 侧所有键经 `redisKey(suffix)` 拼前缀，禁止手写 `` `${REDIS_KEY_PREFIX}...` `` 模板或另起目标环境枚举。
14. **Tooltip 行契约**（`contracts/tooltip.ts`，2026-12-21 起）：`tooltipLineSchema` = `text` + `color` + 可选 `indent`（套装块缩进 0–4）/ `right`（右对齐列：槽位 ｜ 类型、伤害 ｜ 速度；必须是 `text` 的后缀）/ `small`（灰色小字后缀：评级换算 `（2.48% @ 等级 80）`；必须是 `text` 的后缀）/ `copper`（金钱行：约定 `text = '<label>：<formatMoney(copper)>'`，渲染方取 `：` 前的 label 后接金 / 银 / 铜币图标）/ `socket`（`meta|red|yellow|blue|prismatic`，行首插槽图标）/ `parts`（≤12 段多色行：`职业：` + 职业色名段、已镶宝石名按品质色；各段拼接必须等于 `text`）；`tooltipPayloadSchema.iconUrl` 是服务端用 `VITE_ASSET_BASE_URL` 拼装的绝对图标地址（`${base}/icons/<icon>.webp`，未配置则省略）。**`text` 永远是完整纯文本回退**——MCP `get_item` 与已部署老 SDK 只读 `text`，新增展示能力只加可选字段、绝不改 `text` 语义。职业 / 种族位掩码（`utils/player.ts` `classIdsOfMask` / `getAllowableRaceLabels`）：全位（`-1` / `0xffffffff`）与「全部已知位」（ICC 装备的 32767）均视为不限、返回空数组，Tooltip / 详情页据此不出「职业：」「种族：」行。

## 5. 测试规范

- 单测**就近放置**（`src/**/*.test.ts`），Vitest 纯内存运行，零网络 / DB 依赖。
- 表驱动优先：`it.each([...])`，用例描述采用「当 <前置条件> 时应 <预期结果>」。
- 新增或修改 Schema 必须同时补「合法解析 + 非法拒绝」两类用例。

## 6. 任务完成后检查清单

1. `pnpm --filter @acore-wowdb/shared typecheck`
2. `pnpm --filter @acore-wowdb/shared test`
3. 契约字段变更时确认 `apps/server` / `apps/web` / `apps/embed` 已同步（必要时运行根 `make check`）
4. 每轮迭代 CodeReview：按根 CLAUDE.md §3 执行，问题清零后收尾
