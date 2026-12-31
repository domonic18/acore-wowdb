# @acore-wowdb/sync — Claude Code AI 上下文

> 本目录规则是对仓库根 [CLAUDE.md](../../CLAUDE.md) 的补充，通用规则以根文件为准。

## 1. 定位 / 技术栈

- **定位**：离线 ETL 同步器 `wowdb-sync`——把 `acore_world`（MySQL，只读）与 48 个 `.dbc`（注册表 `DBC_LAYOUTS`）合并构建为 35 张 `wowdb_*` 业务表（PostgreSQL 16 派生库），并通过影子表 + 单事务 `RENAME` 零停机切换；另含**零数据库 / 零网络的本地数据工具** `dbc list / check / extract`（校验 DBC 目录与 3.3.5.12340 布局一致、从客户端 MPQ 归档提取 DBC）与独立的**资产管线**（落盘出口按 `ASSETS_SINK` 二选一：COS / 本地目录 `LOCAL_ASSETS_DIR`）：`assets upload`（图标，源按 `ICON_SOURCE` 二选一：acore-resouces HTTP / MPQ 归档 `Interface\Icons\*.blp` → `decodeBlp` → sharp → WebP，不读任何数据库）、`assets maps upload`（读 DBC WorldMapArea / DungeonMap + MPQ 提取 WorldMap 瓦片 4×3 拼图，ffmpeg 转 PNG）、`assets models upload`（读派生库 `wowdb_models` 键集合 + MPQ 提取 M2 / SKIN / BLP）与 `assets previews upload`（读派生库 `wowdb_previews` + acore-resouces 生态预览图，预览图只有这一个源）。
- **技术栈**：TypeScript 5.9（NodeNext ESM）+ zod 4 + mysql2（仅源库）+ pg（仅派生库）+ pino + `cos-nodejs-sdk-v5` + `sharp`（仅图标 RGBA → WebP）；`tsx` 直接运行 CLI；地图贴图资产另用 Node `node:zlib`（MPQ zlib 扇区）+ 外部 `ffmpeg`（RGBA rawvideo → PNG）。派生库 SQL 一律原生 PostgreSQL 方言（`$n` 占位符、`"标识符"` 经 `quoteIdent` 校验），不设 MySQL → PG 转换层。
- **红线**：本包源码**绝不打入 SCF 生产镜像**（见 `.dockerignore` 与 `docker/Dockerfile`）；线上函数不持有 `ACORE_WORLD_*` 凭据。

## 2. 开发命令

```bash
make migrate                                                         # 幂等建表（39 张表：35 业务 + 4 控制；全文索引 ft_* 按目标库可用扩展三档自适应：有 pg_bigm 原样执行 → 否则 pg_trgm（能装则装，opclass 换 gin_trgm_ops，2 字中文词退化为顺序扫描）→ 都不行跳过并 warn；表齐后若存在运行时角色 WOWDB_RUNTIME_ROLE（默认 wowdb_app）则授予控制表写权限：tokens INSERT / UPDATE、audit INSERT / SELECT / DELETE、config SELECT / INSERT / UPDATE / DELETE）
pnpm --filter @acore-wowdb/sync start -- verify                      # 本地只读校验
pnpm --filter @acore-wowdb/sync start -- verify --target staging     # 校验 staging 命名空间（版本键前缀 wowdb:staging:）
pnpm --filter @acore-wowdb/sync start -- full --entities items       # 全量物品同步（原子切表）
pnpm --filter @acore-wowdb/sync start -- full --entities npcs        # 全量 NPC 同步（creatures / spawns / search_index npc）
pnpm --filter @acore-wowdb/sync start -- full --entities zones        # 区域（AreaTable / Map / WMA / DungeonMap → zones / search_index zone）
pnpm --filter @acore-wowdb/sync start -- full --entities objects      # 物体（objects / spawns gameobject / loot gameobject+item+fishing / item_sources）
pnpm --filter @acore-wowdb/sync start -- full --entities vendors      # 商人（vendors / item_extended_costs / item_sources vendor）
pnpm --filter @acore-wowdb/sync start -- full --entities quests       # 任务（quests / quest_relations / item_sources quest / search_index quest）
pnpm --filter @acore-wowdb/sync start -- full --entities spells       # 法术（spells / mounts / trainers / recipes / recipe_reagents / glyphs / skill_lines / talents / talent_tabs / spell_relations / item_sources craft / search_index spell+mount）
pnpm --filter @acore-wowdb/sync start -- full --entities dict         # 字典（item_sets / item_enchants / achievements / achievement_categories / achievement_criteria / factions / titles / currencies / events / search_index achievement+item_set+faction+title+currency+event+skill）
pnpm --filter @acore-wowdb/sync start -- full --entities models       # 3D 模型（物品 / 生物 display → M2 / SKIN / 纹理键，读线上物品 / 生物 display 集合与 MPQ 文件索引）
pnpm --filter @acore-wowdb/sync start -- full --entities previews     # 生态预览图（acore-resouces 坐骑 / 宠物 / NPC 资源图映射到线上物品 / NPC / 法术 → wowdb_previews）
pnpm --filter @acore-wowdb/sync start -- full --entities npcs,zones,objects,vendors,quests,spells,items,dict,models,previews  # 固定全量口径（sync.yml 同此）：区域等级区间读同轮生物，任务根区域与关系读同轮区域 / 实体，物体 / 商人 / 任务 / 法术写 item_sources，items 最后叠加 source_mask，dict 读同轮 items / spells / skill_lines，models 读同轮 items / creatures，previews 读同轮 items / spells / creatures 的 live id 集合
pnpm --filter @acore-wowdb/sync start -- full --entities npcs --limit 500  # 限量冒烟（守卫放开全量比对；带 --limit 时商人货架也不与源库全量比对，字典的套装 / 货币空表只告警）
pnpm --filter @acore-wowdb/sync start -- dbc list                           # 列出同步器实际读取的 48 个 DBC 布局与当前 DBC_DIR（零数据库 / 零网络）
pnpm --filter @acore-wowdb/sync start -- dbc check [--dir <path>]           # 逐布局校验 <name>.dbc 存在且与 3.3.5.12340 布局一致；默认 DBC_DIR，有问题退出码 1
pnpm --filter @acore-wowdb/sync start -- dbc extract [--client <mpqDir>] [--out <dir>] [--overwrite]
                                                                            # 从客户端 Data 目录的 MPQ 归档提取 48 个 DBC（后加载归档优先），默认 MPQ_DIR → DBC_DIR；missing / unsupported > 0 退出码 1
make world-up / make world-down / make world-import ARGS="<path>"           # 可选的本地 acore_world 源库（MySQL 8.0 compose profile）与 AzerothCore SQL 导入（scripts/dev/world-import.sh）
pnpm --filter @acore-wowdb/sync start -- assets upload                    # 图标资产增量上传（落盘出口按 ASSETS_SINK：cos 需 COS_* / local 写 LOCAL_ASSETS_DIR；图标源按 ICON_SOURCE：acore-res 需 ACORE_RES_* / mpq 需 MPQ_DIR；按落盘出口的 manifest 增量，重跑应 uploaded=0）
pnpm --filter @acore-wowdb/sync start -- assets upload --limit 200        # 只传前 200 张待上传图标（冒烟）
pnpm --filter @acore-wowdb/sync start -- assets upload --concurrency 16   # 抓取 + 上传并发（默认 8，范围 1–32）
pnpm --filter @acore-wowdb/sync start -- assets upload --force            # 忽略 manifest 全量重传（启用 CDN 后需配合 PurgeUrlsCache）
pnpm --filter @acore-wowdb/sync start -- assets maps upload              # 世界地图贴图增量上传（DBC_DIR 的 WorldMapArea / DungeonMap + MPQ_DIR 的 Interface\WorldMap 瓦片 + FFMPEG_PATH；不读任何数据库）
pnpm --filter @acore-wowdb/sync start -- assets maps upload --limit 20   # 只传前 20 个待上传贴图（冒烟）
pnpm --filter @acore-wowdb/sync start -- assets maps upload --force      # 忽略 manifest 全量重传（含 missing 重查）
pnpm --filter @acore-wowdb/sync start -- assets models upload             # 3D 模型资产增量上传（读派生库 wowdb_models 的键 + MPQ_DIR 归档；进度记在落盘出口的 wowdb/models-manifest.json）
pnpm --filter @acore-wowdb/sync start -- assets models upload --limit 30  # 只传前 30 个待上传模型对象（冒烟）
pnpm --filter @acore-wowdb/sync start -- assets models upload --force     # 忽略 manifest 全量重传（含 missing 重查）
pnpm --filter @acore-wowdb/sync start -- assets previews upload           # 生态预览图增量上传（读派生库 wowdb_previews + ACORE_RES_*；进度记在落盘出口的 wowdb/previews-manifest.json）
pnpm --filter @acore-wowdb/sync start -- assets previews upload --limit 30  # 只传前 30 张待上传预览图（冒烟）
pnpm --filter @acore-wowdb/sync start -- assets previews upload --force     # 忽略 manifest 全量重传（含 missing 重查）
pnpm --filter @acore-wowdb/sync typecheck
pnpm --filter @acore-wowdb/sync test                                 # 纯内存单测
make test-integration                                                # 真实库切表集成测试
```

正式同步走 GitHub Actions `sync.yml`（`workflow_dispatch` @ self-hosted runner，手动选 staging / production；非 dry_run 先 `migrate` 幂等补表结构再 `full --entities npcs,zones,objects,vendors,quests,spells,items,dict,models,previews`，服务端不执行迁移；`sync_assets`（默认 true）时随后执行 `assets upload`，`sync_maps`（默认 true）时执行 `assets maps upload`——需 runner 服务环境变量 `MPQ_DIR` / `DBC_DIR`（runner 本机路径，不进仓库）与 runner 本机 `ffmpeg`；`sync_models`（默认 true）时执行 `assets models upload`——需 `MPQ_DIR`；`sync_previews`（默认 true）时执行 `assets previews upload`——需 `ACORE_RES_*`；COS_\* / ACORE_RES_\* 为仓库级 secrets / vars，staging 与 production 共用同一个桶）。
`--target` 显式给出时版本键前缀固定为 `wowdb:<target>:`，与该环境服务端的 `REDIS_KEY_PREFIX` 对齐；
省略时 target 由 `APP_ENV` 推导、前缀取 `REDIS_KEY_PREFIX`（本地默认 `wowdb:dev:`）。

## 3. 目录结构约定（五段式 ETL）

```
src/
├── config/      # env.ts（Zod fail-fast，唯一 process.env 读取点；派生库连接串 WOWDB_PG_URL 经 parsePgUrl 解析为 pgConn 供连接池与 *_test 守卫使用，库名由连接串决定、不写死；WOWDB_RUNTIME_ROLE（默认 wowdb_app）为 migrate 授予控制表写权限的运行时角色；DBC_DIR / MPQ_DIR / LOCAL_ASSETS_DIR 的相对路径按仓库根解析，因 CLI 由 pnpm 在 apps/sync 下启动；
│                #   ICON_SOURCE ∈ acore-res | mpq（默认 acore-res）与 ASSETS_SINK ∈ cos | local（默认 cos）为资产管线的源 / 落盘开关，zod 默认 = 运营者现状、.env.example 默认 = 零私有依赖路径；
│                #   导出 cosEnvSchema / acoreResEnvSchema 供 cli/assets.ts 按开关二次校验 fail-fast）
├── extractors/  # 只读批量拉取 acore_world（item / loot：creature + reference + disenchant + gameobject + item + fishing 模板 / creature_template / creature 与 gameobject 刷新点 /
│                #   npc_vendor / 区域等级区间 / quest_template + quest_template_addon + zhCN locale + quest_offer_reward / quest_request_items + quest_poi + 任务起止关系 + quest_money_reward /
│                #   spell.extractor.ts：trainer + trainer_spell + creature_default_trainer + creature_template_spell + item_template 法术槽；
│                #   dict.extractor.ts：game_event + 13 个字典 DBC（ItemSet / SpellItemEnchantment / Achievement / Achievement_Category / Achievement_Criteria / Faction / CharTitles / CurrencyTypes / CurrencyCategory / Holidays / HolidayNames / HolidayDescriptions / SpellIcon）；
│                #   live.extractor.ts：读线上 wowdb_items / wowdb_spells / wowdb_creatures / wowdb_skill_lines 做跨管道实体过滤；
│                #   disable.extractor.ts：运营禁用——acore_world `disables`（sourceType 1 任务 ID 集合 / 2 地图 → 难度位掩码 + 备注）与 mod-keep-out 的 `mod_mko_map_lock`（mapId + zoneID 双非空才是有效封禁行）；缺表只记 `missingTables` 不阻塞；
│                #   model.extractor.ts：ItemDisplayInfo / CreatureDisplayInfo / CreatureModelData 三个 DBC + live display ids（wowdb_items / wowdb_creatures）+ 世界库 creature_template_model）+ 二进制解析 .dbc：dbc/{wdbc,layouts,dbc-source}.ts（ItemDisplayInfo / CreatureDisplayInfo / CreatureModelData / CreatureFamily /
│                #   CreatureType / AreaTable / Map / WorldMapArea / DungeonMap / Lock / LockType / ItemExtendedCost / Faction / QuestXP / QuestFactionReward / QuestInfo / QuestSort /
│                #   Spell（234 字段）+ SpellIcon / CastTimes / Duration / Range / Radius / Mechanic / DispelType / Difficulty / SkillLine / SkillLineCategory / SkillLineAbility / Talent / TalentTab / GlyphProperties /
│                #   ItemSet / SpellItemEnchantment / Achievement / Achievement_Category / Achievement_Criteria / CharTitles / CurrencyTypes / CurrencyCategory / Holidays / HolidayNames / HolidayDescriptions，本服为 locale 展开版、仅 zhCN 有值）；
│                #   layouts.ts 末尾的 DBC_LAYOUTS 注册表列出全部 48 个布局（单测正则扫描源文件防漏登记）；零数据库工具 dbc/dbc-check.ts（checkDbcDir：逐布局读 <name>.dbc → ok / missing / invalid（WdbcFormatError）/ mismatch（DbcLayoutError））与
│                #   dbc/dbc-extract.ts（extractDbcFromClient：按客户端加载顺序枚举 MPQ 归档，后加载者优先读 DBFilesClient\<name>.dbc 写入 DBC_DIR；用各归档 (listfile) 区分 missing 与 unsupported（加密 / 不支持压缩）））；
│                #   mpq/：mpq.ts（最小 MPQ 只读解析器：哈希表 / 块表解密、未压缩与 zlib 扇区，加密 / 其它压缩按缺文件）、mpq-archives.ts（按客户端加载顺序枚举 MPQ_DIR 归档）、
│                #   mpq-source.ts（共享归档访问器：按加载顺序打开全部归档、listfile 并集、后加载者优先的 readFile、close；dbc-extract / mpq-icon-source / map-textures / models-mpq 共用）
├── parsers/     # 纯函数：掉落递归展开（loot.ts）、cu_flags 可见性（visibility.ts）、Lock 开启需求（lock.ts）、阵营与反应（faction.ts：FactionTemplate 反应 + Faction.dbc 基础声望归属）、套装类型（item-set.ts）、
│                #   区域等级分位数（zone-levels.ts）、刷新点投影（zone-projection.ts：世界坐标 → 区域 / 楼层 / 贴图百分比 `area_x / area_y`，室外取包含点且面积最小的 WorldMapArea 行、实例按 DungeonMap 楼层包围盒，未命中回落自带 zoneId 上溯顶级区域；`areaX = (Ymax − y) / (Ymax − Ymin) × 100`、`areaY = (Xmax − x) / (Xmax − Xmin) × 100`）、WorldMapArea 短名整理（area-name.ts）、
│                #   任务奖励口径（quest-rewards.ts：XP / 金钱 / 声望按 QuestXP.dbc 与 quest_money_reward 展开）、
│                #   法术数值口径（spell-values.ts：施法 / 冷却 / 持续 / 距离 / 效果量 / 坐骑识别 / 配方门槛）与描述变量解析（spell-text.ts：AoWoW parseText 口径）、
│                #   3D 模型解析（model.ts：M2 贴图表头 / 物品模型名与纹理槽 / 生物模型路径解析）、
│                #   生态预览图解析（preview.ts：资源目标解析 resolvePreviewTargets / image_key 与标签 / 记录构建 buildPreviewRecords）
├── builders/    # 组装业务宽表与反查表记录流（item / item-source：生物掉落 + 分解产物 + 箱子 / 容器 / 钓鱼 / 采集 / 商人来源 / creature / spawn / search-index / object / vendor / zone：detail_json 带 floorCount（DungeonMap 唯一楼层数）/ worldMapAreaIds / bounds / floorBounds / disabled（运营禁用来源 · 难度 · 备注，`resolveZoneDisabled` 按 disables 地图位与 keep-out 行判定，`disabled` 列同步落 true / false）/ quest：任务 POI 经同轮区域的 WMA 行包围盒与实例楼层包围盒换算 zoneId 与每点 areaX / areaY（无匹配置 null、原始点保留）/ spell：法术域十二张表 + craft 来源 / dict：字典域九张表 + 七类检索行 / model：wowdb_models 物品与生物模型行）
├── loaders/     # 迁移（pipelines/migrate.ts 的 runMigrate：全文索引三档自适应 bigm → trgm → none，SQLSTATE 42P07 / 42701 / 42712 视为幂等跳过）、scope（ITEM / NPC / ZONE / OBJECT / VENDOR / QUEST / SPELL / DICT / MODEL / PREVIEW_SCOPE_TABLES + 各自 CARRY_OVER_OWNERS + 影子表后缀 / 残留表正则常量）、
│                #   carry-over（共享表按归属列带入他方行 + totalCarryOverRows）、columns（共享表插入列清单，编译期完整性检查）、
│                #   影子表建表/写入（LIKE … INCLUDING ALL）、quality-gate（质量守卫 + MIN_SOURCE_RATIO 0.98 + QualityGateError）、单事务切表（含索引 / identity 序列改名复原）、
│                #   run-entity-sync（十张实体管道共用的收尾流水：carry-over → 影子表写入 → 质量守卫 → 切表 → sync_run + 版本键）、sync-runs、verify（只读校验 SQL，对结构化源接口）、
│                #   Redis 版本键（后缀 `VERSION_KEY_SUFFIX` 与前缀 `redisKeyPrefixForTarget` 均取自 shared，target 由 `resolveSyncTargetEnv` 推导）
├── pipelines/   # 按实体串联五段式同步管道（items / npcs / zones / objects / vendors / quests / spells / dict / models / previews .pipeline.ts，结构同构）；
│                #   entities.ts（SYNC_ENTITIES / SyncEntity / FULL_ENTITY_ORDER，契约单测绑定 sync.yml 的 full --entities 顺序）、migrate.ts（runMigrate，供 CLI 与物品管道空库冷启动调用）
├── assets/      # 独立组装/资产管线：共享件 upload-runner.ts（四条资产管线共用的增量上传骨架：读 manifest → planUpload → 有界并发抓取上传 → 分批写回，末次写回失败重试）、
│                #   manifest.ts（Zod 解析 / 增量计划 planUpload / 结果合并 applyResults 的泛型编解码）、concurrency.ts（mapWithConcurrency 自写并发工具）、constants.ts（MANIFEST_CACHE_CONTROL / IMMUTABLE_CACHE_CONTROL）、
│                #   acore-res-client.ts（acore-resouces HTTP 共享客户端：baseUrl 归一化、timeout AbortSignal、login 共享 in-flight promise、ensureOk、authedGet 401 单次重登重试）、
│                #   图标（不读库）icon-source.ts（IconSource 接口：login / listIcons / fetchIcon，可选 close；acore-resouces HTTP 实现：401 抛 UnauthorizedError、404 / 422 → 'missing'；assertIconName 防对象键穿越）、
│                #   mpq-icon-source.ts（ICON_SOURCE=mpq 的实现：枚举各归档 (listfile) 中 Interface\Icons\*.blp，名称 = 小写去扩展名与 DBC 图标名同口径，后加载归档覆盖；BLP 经 @acore-wowdb/shared 的 decodeBlp → RGBA → WebpTranscoder，解码失败 warn + 'missing'）、
│                #   webp-transcoder.ts（sharp：raw RGBA → WebP，产物扩展名契约 .webp 与 acore-res 源一致）、local-uploader.ts（ASSETS_SINK=local 的 Uploader：对象键即 LOCAL_ASSETS_DIR 下相对路径，先 .tmp 再 rename，越出目录的键拒绝；Content-Type / Cache-Control 不落盘）、
│                #   cos-uploader.ts（Uploader 接口 + cos-nodejs-sdk-v5 回调 → Promise 封装，getObject 404 → null）、assets-pipeline.ts（runAssetsUpload：登录 → 列表 → 读 manifest → 并发抓取上传 → 分批写回）；
│                #   世界地图贴图（不读库）：map-textures.ts（WorldMapArea 行解析 + AreaName → 贴图目录名归一化与别名表 + 楼层 / 瓦片枚举 + 4×3 拼图）、png-transcoder.ts（ffmpeg stdin RGBA rawvideo → stdout PNG）、maps-pipeline.ts（贴图键集合 → 落盘出口 + maps-manifest.json）；
│                #   3D 模型（读派生库 wowdb_models + MPQ 归档）：models-mpq.ts（listfile 并集 + 归档读文件）、models-pipeline.ts（键集合 → 读字节 → 落盘出口 + manifest）；
│                #   生态预览图（acore-resouces HTTP）：preview-source.ts（login / listResources / listImages / fetchImage，401 抛 UnauthorizedError、404 / 422 → 'missing'、路径校验防穿越）、previews-pipeline.ts（目录去重 → 按 manifest 增量抓取上传 + 分批写回）
├── logger.ts    # pino 日志（输出至 stderr，保持 stdout 纯净 JSON）
└── cli/         # CLI 入口，仅本目录允许 console：cli.ts 顶层分发（migrate 建连 → runMigrate / full / verify / dbc / assets / help）；
                 #   context.ts（连接配置与 requireAcoreResEnv / previewsSourceFromEnv）、usage.ts（USAGE 由 FULL_ENTITY_ORDER 与 DBC_LAYOUTS 插值）、
                 #   full.ts（full --entities，逐实体经 pipelines/entities.ts 固定顺序，空库冷启动先种 items）、verify.ts、dbc.ts、assets.ts（createAssetsUploader 按 ASSETS_SINK 选 COS / 本地目录、createAssetsIconSource 按 ICON_SOURCE 选 HTTP / MPQ 源，四条资产管线共用；COS_* 仅 ASSETS_SINK=cos 时必填、ACORE_RES_* 仅 ICON_SOURCE=acore-res 与预览图需要）
tests/
├── fixtures/    # 3.3.5a 黄金回归样本（loot-cases.json、迷你 DBC 等）
├── helpers/     # 测试构造器（wdbc-builder.ts 迷你 DBC 编码；wdbc-fixtures.ts 世界 DBC 样本：AreaTable / Map / WorldMapArea / DungeonMap / Lock / LockType；spell-fixtures.ts 法术样本；mpq-builder.ts 迷你 MPQ 夹具；blp-builder.ts 迷你 BLP2（raw BGRA）夹具）
└── *.integration.test.ts  # 真实 acore_world + <库名>_test 集成测试（items / npcs / quests / zones-objects-vendors / spells / dict；独立 vitest.integration.config.ts 内 PipelineSequencer 固定顺序 items → npcs → quests → zones-objects-vendors → spells → dict 后串行；该配置把 .env 连接串的库名重定向到 <基名>_test（基名 = 连接串库名去掉末尾 _test），各文件 beforeAll 另有 pgConn.database 以 _test 结尾的守卫）
```

**依赖方向（强制）**：`parsers/` 必须是**零数据库 / 零文件 I/O 的纯函数**；只允许依赖 `@acore-wowdb/shared`、`@acore-wowdb/db` 与 mysql2/pg/pino/zod；禁止引入 `apps/server`、`apps/web`、`apps/embed`（ESLint 静态阻断）。`assets/` 只依赖全局 `fetch` + `cos-nodejs-sdk-v5` + `sharp` + Node 内置模块（`node:zlib` / `node:child_process` / `node:fs`），通过 `IconSource` / `Uploader` / `WebpTranscoder` / `MapTextureFileSource` / `PngTranscoder` / `ModelObjectSource` / `PreviewImageFetcher` 接口注入，单测用假实现零网络零 COS（`webp-transcoder.test.ts` 例外：真 sharp 内存转码）。BLP 解码只用 `@acore-wowdb/shared` 的 `decodeBlp`，禁止在本包再写解码器。

两条源路径的 acore-resouces HTTP 客户端已统一 `assets/acore-res-client.ts`，但对外语义保持各自原样（HTTP 图标源每次显式 `login()` 重登；预览源复用 token 并内联 401 重试）。

## 4. 编码规范

### 命名约定

| 类型 | 规范 | 示例 |
|------|------|------|
| 文件 | `kebab-case.ts`；仓储/构建器可用 `<domain>.builder.ts` | `visibility.ts` |
| 纯函数 | `camelCase` 动词开头 | `classifyVisibility` |
| 记录类型 | `<Entity>Record` / `<Entity>Input` | `VisibilityInput` |

### 架构强制项（违反视为事故级）

1. **源库只读**：`acore_world` 账号只有 `SELECT`，代码中禁止出现针对源库的 `INSERT/UPDATE/DELETE/DDL`。
2. **切表必须走影子表且按实体 scope**：写入 `wowdb_*__next`，质量守卫通过后在**单事务**内切换该实体的 scope 表（`SET LOCAL lock_timeout = '10s'` → 每表 `ALTER TABLE x RENAME TO x__old` / `x__next RENAME TO x` / `DROP TABLE x__old` → 把 LIKE 复制出的 `__next` 默认索引名与 identity 序列名改回原名，任一语句失败整体 ROLLBACK、线上表原样；`ITEM / NPC / ZONE / OBJECT / VENDOR / QUEST / SPELL / DICT / MODEL / PREVIEW_SCOPE_TABLES`，并集当前覆盖 `CONTENT_TABLES` 35 张中的 33 张，未接入的 2 张（`wowdb_item_random_enchants` / `wowdb_scaling_stats`）由 `loaders/scope.test.ts` 显式钉住，最终收敛至全部 35 张）；`wowdb_sys_*` 四张控制表永不参与切表。失败只 drop 影子表并记 `failed`，绝不带病切表。
3. **切换必须写 `wowdb_sys_sync_runs`**（`sync_version`、`target_env`、`status`、`dbc_fingerprint`、`stats_json`、`duration_ms`）并刷新 Redis 版本键；多实体逐实体各写一行。`started_at` / `finished_at` 为 `timestamptz(3)`，一律由库端 `now()` 写入；`id` 经 `INSERT … RETURNING id` 取回。
4. **可见性软标记**：数据全量入库，噪音靠 `cu_flags` 屏蔽，禁止物理删除行。
5. **共享表跨 scope 必须 carry-over**（`loaders/carry-over.ts`）：`search_index` / `spawns` / `loot_index` / `item_sources` 同属多个 scope，每个管道在 `*_CARRY_OVER_OWNERS` 里声明自己重建的「归属」行（`entity_type` / `loot_type` / `(source_type, ref_type)`），其余行从线上表原样带入影子表并由守卫核对行数；新实体接入共享表时必须声明归属，不得让任一管道清空他人行。**全量顺序固定 `npcs,zones,objects,vendors,quests,spells,items,dict,models,previews`**：区域等级区间读同轮生物，任务根区域沿同轮区域上溯、关系与来源只留线上已有实体，物体 / 商人 / 任务 / 法术写 `item_sources`（法术写 `craft`），物品管道最后叠加 `source_mask`，字典管道读同轮物品 / 法术 / 专业只物化线上已有实体，模型管道读同轮物品 / 生物的 display 集合，预览图管道读同轮物品 / 法术 / 生物的 id 集合。物品管道带入的 `wowdb_item_sources` / `wowdb_loot_index` 行按**本轮**物品集过滤：源库删物品后，物体 / 商人 / 任务 / 法术管道上一轮按旧物品集写入的行会悬空，而归属管道在物品切表前读不到新物品集，不剔除守卫永远无法通过——剔除数以 warn 记日志，下一轮归属管道重建后自然对齐（因此删物品后要跑两轮才全量收敛）。空库冷启动：`full` 全量（不带 `--limit`、实体列表含 `items`）检测到线上 `wowdb_items` 为空时自动先单独同步一轮物品作种子（物体 / 商人 / 任务 / 法术 / 字典 / 模型 / 预览都读线上物品集，而 `items` 排在它们之后），坐骑 `source_mask` 同样第二轮才收敛。
6. **真相源在 DBC 的名称由同步器入库**（生物类型 / 家族 / 物体开启技能 / 阵营中文名写 `detail_json`），不在 `packages/shared` 硬编码；`creature.IconName` 是 gossip 光标不是头像，NPC 头像只取 `CreatureDisplayInfo.PortraitTextureName` → `CreatureFamily.IconFile`。区域 `name_en` 在拿到 enUS AreaTable（`DBC_ENUS_DIR`）前暂取 `WorldMapArea.AreaName`（客户端短名，`parsers/area-name.ts` 只整理空白与介词大小写、不纠正拼写），`humanizeAreaName` 的用例是 golden，改动需同提交更新。
7. 解析器改动必须同步更新黄金样本（`tests/fixtures/`）与回归用例。
8. **`wowdb_loot_index` 的 `source_id` 语义随 `loot_type` 变化**：`creature` → `creature_template.entry`；`disenchant` → `item_template.DisenchantID`（即 `disenchant_loot_template.Entry`），由物品管道 `buildDisenchantLoot` 写入，不产生 `item_sources` 行；分解材料的 `source_mask` 与掉落来源**按位或**叠加（同一材料既可能掉落也可能分解获得），禁止覆盖写。
9. 日志统一 `pino`；仅 `src/cli/` 允许 `console`。
10. **`loot_index.source_id` 对非生物掉落的语义**：`gameobject` → `gameobject_template.entry`（箱子 / 钓鱼池 `Data1`）；`item` → 容器物品 ID（`item_loot_template` 锁盒 / 包裹）；`fishing` → 区域名 `areaId`（`fishing_loot_template`）。Lock.dbc 八组开启键只取 Type 2（技能）并经 `LOCK_TYPE_SKILL_LINES` 映射 SkillLine，一把锁多种技能取最低值，钥匙（Type 1）不计入 `req_skill_*`。
11. **质量守卫的 `limited` 口径**：CLI 带 `--limit` 时各实体只同步子集，源库全量行数比对必须跳过（`expected*: null`）；商人管道本身不限行但依赖线上物品 / 生物集合，因此 `--limit` 时同样传 `limited: true` 跳过「货架行数 ≥ 源库 98%」比对，FK / 唯一键 / 空表检查保留。法术管道同理：`limited` 时 `expectedSpells: null`，且附属表（训练师 / 配方 / 材料 / 雕文 / 坐骑）只保留线上已有物品与生物、抽样库下可能为空，空表降级为告警而非失败。字典管道同理：`limited` 时 `expected*` 全为 null，套装 / 货币依赖线上物品、抽样库下可能为空（`checkEntityTable(..., dependentOnLive = true)` 降级为告警）；全量模式下 `expectedItemSets` / `expectedCurrencies` 按 `stats_json.skipped` 的预期跳过数（空套装 / 部件全缺 / 货币物品不在线上）扣减后再比 98%。
12. **任务的可见性与关系口径**：`Flags & (TRACKING | UNAVAILABLE)`、`MinLevel > 80`（永不可接）或命中核心 `disables`（sourceType 1）的任务照常入库且列表 / 搜索屏蔽（`EXCLUDE_FOR_LISTVIEW`；命中 disables 的再叠 `SERVER_DISABLED`，详情直达打「已禁用」而不是「内部 / 不可接」），都不产生 `item_sources` 行；任务管道的源库锚点带 `disables:quests=<n>`，运营改禁用后重跑即刷新版本键；`wowdb_quest_relations.relation_type` 覆盖 `starter_npc` / `ender_npc` / `starter_object` / `ender_object` / `starter_item` / `prev_quest` / `prev_quest_neg`（`PrevQuestID < 0`：前置须「进行中」而非已完成）/ `next_quest` / `breadcrumb` / `exclusive_group` / `reward_item` / `reward_choice_item` / `reward_next_quest` / `provided_item` / `objective_npc` / `objective_object` / `required_item`，`ref_id` 只指向线上已有的任务与实体，缺失计数只进 `stats_json.skipped` 不算失败。
13. **法术域口径**（`SPELL_SCOPE_TABLES` 十二张）：法术分类优先级 坐骑 8 > 天赋 2 > 雕文 9 > SkillLine > 贸易技能 3 > 0；**每条法术记录与每条坐骑记录都必须各写一行 `search_index`**（守卫按 parity 核对，`spell` 的 `quality` 固定 `-1`、`sub_text` 放等级）；坐骑只认 `SPELL_EFFECT_APPLY_AURA` + 光环 78（`MOD_MOUNTED`）且 `miscValue > 0`（3.3.5a 无 `Mount.dbc`），飞行 / 地面与速度由教会它的物品所需骑术等级或裁缝 / 制皮判定；配方必须能产出线上已有物品，否则只计 `missingItemRefs` 不写行；训练师按 `creature:spell` 去重；天赋树缺失时该天赋与它的 `talent` 关系**都不入库**（关系不得悬空指向未持久化的天赋）；`wowdb_spell_relations.relation_type` 为 `item_trigger` / `item_teach`（`item_template.spelltrigger = 6`）/ `npc_cast` / `glyph` / `talent` / `trigger` / `teach`，`ref_id` 只指向线上已有实体，守卫按 `refTargets` 分表核对孤儿。
14. **字典域口径**（`DICT_SCOPE_TABLES` 十张，`dict.pipeline.ts`）：物品附魔 `wowdb_item_enchants` 整表直落 `SpellItemEnchantment.dbc`（本服 2,656 行；物品 `socketBonusSpellId` / 附魔槽 / 浮窗 `ench` 参数指向的都是该表 ID 而非 Spell.dbc），不依赖线上物品、不写检索行，`gem_item_id` 为宝石物品 ID（`Src_itemID`，非宝石行 NULL）、`effects_json` 只保留 Effect 非 0 的槽位，守卫只比 DBC 行数 98%（名称非空率不作门禁，本服有 1 条空名行）；套装只物化线上已有部件（`items_json.pieces`）与加成法术（`bonuses_json`，取线上 `wowdb_spells` 的名称 / 图标 / 已解析描述），`class_mask` 为部件 `allowable_class_mask` 按位或（任一全职业即全职业），类型按 `parsers/item-set.ts`（专业 > PvP 名称 > 节日名称 > 团队 ≥5 件且最高装等 ≥76 > 副本 ≥3 件 > 其他）；成就 `name_zh` 取标题 → 描述 → `成就 #ID` 占位，`flags & 1`（计数器 / 统计页）与无声望条阵营（`reputationListId ≤ 0`）只在 **search_index** 落 `EXCLUDE_FOR_LISTVIEW`，实体表保留全量；`prev_achievement_id` 只在 `superceded` 指向已有成就时落值，`referredAchievement` 不在成就表的标准只计 `orphanCriteria`；阵营 `side` 由 `parsers/faction.ts` 的 `resolveFactionSide`（按种族取最后一个命中槽位的基础声望，敌对 < -3000）推导；头衔女性名为空时回退男性名，`%s` 占位原样保留；货币名称 / 图标 / 描述取线上物品，`CurrencyCategory` 未命中时 `category_id = NULL`；事件 `occurence` / `length` 分钟 ×60 落 `detail_json`，`name_zh` 取 HolidayNames zhCN、无节日时回退英文 `description`；**每条套装 / 成就 / 阵营 / 头衔 / 货币 / 事件记录与线上每行 `wowdb_skill_lines` 都必须各写一行 `search_index`**（守卫按 parity 核对，`skill` 行与线上专业表行数对齐），`quality` 固定 `-1`；DBC 指纹 `DT:<ItemSet 16 位>,misc:<其余 12 文件 24 位>`，源库锚点 `game_event=<行数>`。
15. **图标资产管线口径**（`assets/`，CLI `assets upload`）：上传**整库**而非派生库子集，图标源按 `ICON_SOURCE` 二选一——`acore-res`（acore-resouces `/api/preview/icons` 列表，约 25.8k）/ `mpq`（枚举 `MPQ_DIR` 各归档 `(listfile)` 的 `Interface\Icons\*.blp`，路径大小写与分隔符归一后去重，约 25.8k；后加载归档覆盖前者；BLP 经 shared `decodeBlp` → RGBA → sharp WebP（quality 80 / alphaQuality 90），解码失败或归档读不出一律 `missing`）；两源的对象键与扩展名契约相同：`<COS_PREFIX>/icons/<name>.webp`（名称小写、与 DBC 图标名同口径），前端 / embed 零改动。落盘出口按 `ASSETS_SINK` 三选一——`cos`（`Content-Type: image/webp`、`Cache-Control: public, max-age=31536000, immutable`）/ `s3`（同一 metadata 语义，走 S3_* 配置的 S3 兼容对象存储）/ `local`（`LOCAL_ASSETS_DIR/<COS_PREFIX>/…`，metadata 不落盘由静态服务器决定）；进度唯一真相是落盘出口的 `<COS_PREFIX>/assets-manifest.json`（`{version:1, updatedAt, icons, missing}`），增量 = 列表 ∖ (icons ∪ missing)，**本地不另存任何进度**；失败语义：源端 404 / 422 / 解码失败 → `missing` 永不重试，网络 / 5xx / 落盘错误 → `failed` 并 `exitCode = 1`，成功项每 500 张写回 manifest 可续跑；401 只重登一次并重试一次（共享同一个登录 promise，禁止风暴）；图标名经 `assertIconName` 校验（拒绝空 / `/\` / 控制字符）再 `encodeURIComponent`，防路径穿越；`cos-nodejs-sdk-v5` 的 `.promise()` 类型是假的，**必须走回调封装**；该命令不读任何数据库；`COS_*` 仅 `ASSETS_SINK=cos` 时必填、`S3_*` 仅 `ASSETS_SINK=s3` 时必填、`ACORE_RES_*` 仅 `ICON_SOURCE=acore-res` 时必填（CLI 内按开关二次校验 fail-fast，缺省不影响其他子命令）；MPQ 源持有归档句柄，`cmdAssetsIcons` 以 `try/finally` 调 `close()` 释放。四条资产管线（icons / maps / models / previews）共用同一落盘出口选择（`createAssetsUploader`）与同一增量上传骨架（`assets/upload-runner.ts`：末次 manifest 写回失败也会重试，不再只有 maps 管线跟踪脏标记），预览图源固定为 acore-resouces。
16. **区域 / 任务地图投影口径**：`wowdb_zones.detail_json` 带 `floorCount`（DungeonMap **唯一** floor 数，不是行数）、`worldMapAreaIds`（该区域对应的 WorldMapArea 行 ID）与 `bounds`（WMA 四界）/ `floorBounds`（实例各楼层包围盒），供 Web 地图与任务 POI 投影共用一套换算；刷新点 `wowdb_spawns.area_x / area_y` 按 `parsers/zone-projection.ts`（规则见文件头注释，共享 `projectToAreaXY` / `walkToRoot`，上溯用 visited 集合终止而非固定深度）落库，无贴图坐标为 NULL 而不是 0。任务 `detail_json.poi[]`（QuestPOI.dbc：`floor / mapId / worldMapAreaId / priority / objectiveIndex`）由任务构建器读**同轮** `liveZones` 的 `detail_json` 建 `wmaId → bounds` 与 `mapId → floorBounds` 索引：室外 POI 按 WMA 行 bounds、实例 POI 按 `mapId + floor` 包围盒换算每点 `areaX / areaY`（与刷新点共用 `projectToAreaXY`，仅此处夹取 0–100）并补 `zoneId`（实例沿 `walkToRoot` 上溯到任务所属根区域），无匹配置 null、原始 x / y 保留；因此 **zones 必须先于 quests 同轮同步**（顺序已固定），旧库无这些字段时任务 POI 的投影为空，Web 不渲染地图。
17. **地图贴图资产管线口径**（CLI `assets maps upload`，不读任何数据库）：贴图集合来自 `DBC_DIR/WorldMapArea.dbc`（四界非零且 AreaID ≠ 0 的行）——`AreaName` 归一化（小写去非字母数字）即 `Interface\WorldMap\<Dir>\` 目录名（别名表仅 `sunwellplateau → sunwell`），单层 `<dir><1..12>.blp`、多层 `<dir><floor>_<tile>.blp`（floor 从 1 起），目录内其它前导的叠加图（如 `CrystalLake1` / `ElwynnHighlight`）不认；12 块 256×256 按 4 列 × 3 行 row-major 拼成 1024×768 RGBA，缺失瓦片保持透明，经 `FFMPEG_PATH`（默认 `ffmpeg`）从 stdin rawvideo 转 PNG 到 stdout（Homebrew ffmpeg 无 libwebp 编码器，**不输出 webp**）；瓦片经 `MPQ_DIR` 按客户端加载顺序枚举的归档读取（`extractors/mpq/mpq-archives.ts`，仅未压缩 / zlib 扇区，加密或其它压缩按缺文件）。对象键 `<COS_PREFIX>/maps/<areaId>-<floor>.png`，最低楼层同时写 `<areaId>.png` 别名（单层区域直接 `<areaId>.png`），`image/png`、`public, max-age=31536000, immutable`；进度唯一真相是所选落盘出口的 `<COS_PREFIX>/maps-manifest.json`（`{version:1, updatedAt, maps, missing}`，键为不带 `maps/` 前缀的对象键后缀）：目录在 MPQ 中不存在的区域**不进集合**（经典副本多数无贴图，Web 侧 `onError` 降级）；瓦片全部读不到 / 解码失败 → `missing` 永久跳过（`--force` 才重查），网络 / ffmpeg / 对象存储错误不入 manifest、计 `failed` 且退出码 1，每 20 个条目写回一次（manifest 写入串行化）；需要 `COS_*` + `MPQ_DIR` + `DBC_DIR` + `FFMPEG_PATH`；`MPQ_DIR` 必须放在非 TCC 保护目录（自托管 runner 由 launchd 启动，读 `~/Downloads` 会卡在 macOS 授权弹窗上永久挂起）；`DBC_DIR` / `MPQ_DIR` 是 runner 本机路径，由 runner 服务环境变量提供（不进仓库与 GitHub variables）。
18. **3D 模型域口径**（`MODEL_SCOPE_TABLES` 一张，`models.pipeline.ts`）：`wowdb_models (kind, display_id)` 唯一，`textures_json` 为 `[{slot, key}]`（slot = M2 贴图槽序号，key 为不带扩展名的小写 `/` 路径键，客户端拼 `.m2` / `.skin` / `.blp`）；物品模型由 `ItemDisplayInfo.ModelName_1/2` 匹配 `item/objectcomponents/**/*.m2`（精确主干 → `<base>_<3 字母>` 变体，优先 `hum` / `huf`），纹理槽 type 0 取文件名、type 2 按序消费 `ModelTexture_1/2` 拼同目录 `<modelDir>/<name>.blp`；生物模型由 `CreatureDisplayInfo → CreatureModelData.ModelPath` 解析 `creature/<path>.m2` + `<path>00.skin`（`ExtendedDisplayInfoID != 0` 为角色模型，跳过），纹理槽 type 11/12/13 按序消费 `TextureVariation_1..3`；未能解析的纹理槽直接跳过；`--limit` 时 `expectedModels: null`，质量守卫 `checkKeyedTable('wowdb_models', ['kind','display_id'], [])`。
19. **3D 模型资产管线口径**（CLI `assets models upload`）：待传键集合来自派生库 `wowdb_models`（`m2_key`、`skin_key`、`textures_json[].key` 并集，不读 DBC），经 `MPQ_DIR` 归档读取原始字节（`<key>.m2` / `.skin` / `.blp`），上传 `<COS_PREFIX>/models/<key>.<ext>`（`application/octet-stream`、`public, max-age=31536000, immutable`）；进度唯一真相是所选落盘出口的 `<COS_PREFIX>/models-manifest.json`（`{version:1, updatedAt, models, missing}`，`models` 为已上传键的排序字符串数组）：MPQ 读不到 → `missing` 永久跳过（`--force` 才重查），网络 / 对象存储错误不入 manifest、计 `failed` 且退出码 1，每 500 个写回一次；需要 `COS_*` + `MPQ_DIR` 与派生库连接（`WOWDB_PG_URL`）。
20. **生态预览图域口径**（`PREVIEW_SCOPE_TABLES` 一张，`previews.pipeline.ts`）：表 `wowdb_previews (entity_kind, entity_id, image_key)` 唯一，`entity_kind` ∈ item / npc / spell，`source_kind` ∈ mount / pet / npc；资源来自 acore-resouces `GET /api/resources/{kind}`（分页 100，目标优先级 `dbc.item.id` → `item_template.entry` / `creature_template.entry`；item 与 npc 目标都按 order item → npc → spell 展开并只保留线上已有实体），图片来自 `GET /api/resources/{kind}/{id}/assets` 的 `image_files`，仅保留 png / gif / jpeg / webp；`image_key = <source_kind>/<sha1(relative_path)[0:20]><ext>`（小写扩展名），`label` 取文件名去扩展名（截断 255）；管道不读 DBC / MPQ，只并行拉三个资源列表 + 读线上 `wowdb_items / wowdb_spells / wowdb_creatures` id 集合；质量守卫 `checkKeyedTable('wowdb_previews', ['entity_kind','entity_id','image_key'], [])` 并核对三类 `entity_id` 孤儿数为 0（无源库全量行数比对，`--limit` 只截断选中资源子集）；`ACORE_RES_*` 仅该实体与预览图资产命令需要。
21. **生态预览图资产管线口径**（CLI `assets previews upload`）：待传目录来自派生库 `wowdb_previews`（按 `image_key` 去重升序，首次出现的 `source_path / media_type` 为准），经 `PreviewSource.fetchImage` 下载原始字节，上传 `<COS_PREFIX>/previews/<image_key>`（`Content-Type` 取行内 `media_type`、`public, max-age=86400`）；进度唯一真相是所选落盘出口的 `<COS_PREFIX>/previews-manifest.json`（`{version:1, updatedAt, previews, missing}`）：源端 404 / 422 → `missing` 永久跳过（`--force` 才重查），网络 / 401 / 对象存储错误不入 manifest、计 `failed` 且退出码 1，每 500 个写回一次；`relative_path` 经 `assertPreviewPath` 校验（拒绝绝对路径、反斜杠、控制字符、空段 / `.` / `..`）后逐段 `encodeURIComponent`；401 只重登一次并重试（共享登录 promise）；需要 `COS_*` + `ACORE_RES_*` 与派生库连接（`WOWDB_PG_URL`）。
22. **运营禁用口径**（`CU_FLAGS.SERVER_DISABLED = 0x04`，与 `EXCLUDE_FOR_LISTVIEW` 的「内部 / 占位」语义分开）：物品取 `item_template.Flags & ITEM_FLAG_DEPRECATED (0x10)`（客户端「Cannot equip or use」，核心不强制拦截）→ `SERVER_DISABLED | EXCLUDE_FOR_LISTVIEW`；任务取核心 `disables` sourceType 1（同上，见 12）；区域取 `disables` sourceType 2（`flags` 是难度位掩码，第 k 位 → 难度 k；只对实例地图有意义）与 mod-keep-out `mod_mko_map_lock`（模块 SQL 按 `mapId AND zoneID` 匹配，**mapId 或 zoneID 为 NULL 的行永远不会生效**，构建器只认双非空行）→ `wowdb_zones.disabled = true` + `detail_json.disabled = { sources: ['disables' | 'keepout'], modes: [1..4], comment }`（两来源都命中时 sources 合并、备注以 ` / ` 拼接），**区域不隐藏**（列表打「未开放」、详情横幅说明来源 / 难度 / 备注）；区域管道的源库锚点带 `disables:maps=<n>,keepout=<n>`。`disables` 的法术（sourceType 0）与成就条件（4）不在本口径内。

## 5. 测试规范

- `parsers/` 纯函数单测**就近放置**（`src/parsers/*.test.ts`），表驱动 `it.each`，用例描述「当 <前置条件> 时应 <预期结果>」。
- 依赖数据库 / DBC 文件的验证放 `tests/*.integration.test.ts`，需先 `make dev-up`。
- DBC 工具单测同样就近：`extractors/dbc/layouts.test.ts`（`DBC_LAYOUTS` 注册表正则扫描源文件防漏登记）、`dbc-check.test.ts`（临时目录 + `encodeWdbc` 造 ok / missing / invalid / mismatch，传子集布局）、`dbc-extract.test.ts`（`buildMpq` 造 base + patch 两份归档验证后加载者优先 / skipped / --overwrite / unsupported 与 missing 的区分；APFS 大小写不敏感，不测文件名大小写）。
- `assets/` 单测同样就近（图标：`manifest.test.ts` / `icon-source.test.ts` / `acore-res-client.test.ts` / `concurrency.test.ts` / `upload-runner.ts` 覆盖在 `assets-pipeline.test.ts` / `mpq-icon-source.test.ts`（`tests/helpers/blp-builder.ts` 造 raw BGRA BLP2，`buildMpq` 造多归档验证去重 / 后者优先 / missing / 解码失败，假 `WebpTranscoder`）/ `webp-transcoder.test.ts`（真 sharp 2×2 RGBA → 断言 RIFF / WEBP 并用 sharp 回读尺寸）/ `local-uploader.test.ts`（临时目录 put / get 往返、缺失 null、覆盖、越界键拒绝）；地图贴图：`extractors/mpq/mpq-archives.test.ts` / `extractors/mpq/mpq.test.ts`（`tests/helpers/mpq-builder.ts` 自造夹具，`afterEach` 必须关闭 `MpqArchive` 句柄）/ `map-textures.test.ts`（目录名归一化 / 楼层枚举 / 4×3 拼图）/ `png-transcoder.test.ts` / `maps-pipeline.test.ts`；模型：`models-pipeline.test.ts` + `parsers/model.test.ts` / `builders/model.builder.test.ts`；预览图：`preview-source.test.ts` / `previews-pipeline.test.ts` / `parsers/preview.test.ts`；投影：`parsers/zone-projection.test.ts` + `builders/zone.builder.test.ts` / `builders/quest.builder.test.ts`；运营禁用：`extractors/disable.extractor.test.ts`（假 `WorldDbClient`，含缺表分支），`resolveZoneDisabled` 的用例在 `builders/zone.builder.test.ts`；集成测试按源库 `disables` / `mod_mko_map_lock` 实时推算期望值，不写死哪些夹具被禁用；loaders：`loaders/quality-gate.test.ts`（假 `WowDbClient` 覆盖空表 / 比率 / 唯一键 / 孤儿 / carry-over / search_index parity）、`loaders/run-entity-sync.test.ts`、`loaders/columns.test.ts`；pipelines：`pipelines/entities.test.ts`（`FULL_ENTITY_ORDER` 与 `sync.yml` 契约）），**零网络零 COS**：`fetchFn` 注入假 fetch（按 `decodeURIComponent(pathname)` 路由）、`Uploader` / `IconSource` / `MapTextureFileSource` / `PngTranscoder` / `ModelObjectSource` / `PreviewImageFetcher` 用内存假实现；真实 COS 的验证用本地 `assets upload --limit` / `assets maps upload --limit` / `assets models upload --limit` / `assets previews upload --limit` 冒烟。
- 黄金样本（掉落、法术、坐标、任务 DAG、可见性）变更必须随解析逻辑同提交。

## 6. 任务完成后检查清单

1. `pnpm --filter @acore-wowdb/sync typecheck`
2. `pnpm --filter @acore-wowdb/sync test`
3. 新增/修改表结构时同步 `packages/db`（DDL + `schema.ts` + `tables.ts`）与 `docs/arch/02`
4. 确认未引入对源库的写操作，且未把同步器代码带进生产镜像（`docker/Dockerfile` 仅构建 shared/db/web/embed/server）
