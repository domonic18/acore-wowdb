# @acore-wowdb/sync — Claude Code AI 上下文

> 本目录规则是对仓库根 [CLAUDE.md](../../CLAUDE.md) 的补充，通用规则以根文件为准。

## 1. 定位 / 技术栈

- **定位**：离线 ETL 同步器 `wowdb-sync`——把 `acore_world`（只读）与 245 个 `.dbc` 合并构建为 39 张 `wowdb_*` 业务表，并通过影子表 + 单语句原子 `RENAME TABLE` 零停机切换；另含独立的**资产管线**：`assets upload`（图标 acore-resouces → COS，不读任何数据库）、`assets sounds upload`（MPQ 归档提取 + ffmpeg 转 OGG → COS）、`assets models upload`（读派生库 `wowdb_models` 键集合 + MPQ 提取 M2 / SKIN / BLP → COS）与 `assets previews upload`（读派生库 `wowdb_previews` + acore-resouces 生态预览图 → COS）。
- **技术栈**：TypeScript 5.9（NodeNext ESM）+ zod 4 + mysql2 + pino + `cos-nodejs-sdk-v5`；`tsx` 直接运行 CLI；声音资产另用 Node `node:zlib`（MPQ zlib 扇区）+ 外部 `ffmpeg`（Ogg Opus）。
- **红线**：本包源码**绝不打入 SCF 生产镜像**（见 `.dockerignore` 与 `docker/Dockerfile`）；线上函数不持有 `ACORE_WORLD_*` 凭据。

## 2. 开发命令

```bash
make migrate                                                         # 幂等建表（42 张表）
pnpm --filter @acore-wowdb/sync start -- verify                      # 本地只读校验
pnpm --filter @acore-wowdb/sync start -- verify --target staging     # 校验 staging 命名空间（版本键前缀 wowdb:staging:）
pnpm --filter @acore-wowdb/sync start -- full --entities items       # 全量物品同步（原子切表）
pnpm --filter @acore-wowdb/sync start -- full --entities npcs        # 全量 NPC 同步（creatures / spawns / search_index npc）
pnpm --filter @acore-wowdb/sync start -- full --entities zones        # 区域（AreaTable / Map / WMA / DungeonMap → zones / search_index zone）
pnpm --filter @acore-wowdb/sync start -- full --entities objects      # 物体（objects / spawns gameobject / loot gameobject+item+fishing / item_sources）
pnpm --filter @acore-wowdb/sync start -- full --entities vendors      # 商人（vendors / item_extended_costs / item_sources vendor）
pnpm --filter @acore-wowdb/sync start -- full --entities quests       # 任务（quests / quest_relations / item_sources quest / search_index quest）
pnpm --filter @acore-wowdb/sync start -- full --entities spells       # 法术（spells / mounts / trainers / recipes / recipe_reagents / glyphs / skill_lines / talents / talent_tabs / spell_relations / item_sources craft / search_index spell+mount）
pnpm --filter @acore-wowdb/sync start -- full --entities dict         # 字典（item_sets / achievements / achievement_categories / achievement_criteria / factions / titles / currencies / events / search_index achievement+item_set+faction+title+currency+event+skill）
pnpm --filter @acore-wowdb/sync start -- full --entities sounds       # 声音（wowdb_sounds + 生物 / 法术 / 物品关联表，关联只留线上已有实体）
pnpm --filter @acore-wowdb/sync start -- full --entities models       # 3D 模型（物品 / 生物 display → M2 / SKIN / 纹理键，读线上物品 / 生物 display 集合与 MPQ 文件索引）
pnpm --filter @acore-wowdb/sync start -- full --entities previews     # 生态预览图（acore-resouces 坐骑 / 宠物 / NPC 资源图映射到线上物品 / NPC / 法术 → wowdb_previews）
pnpm --filter @acore-wowdb/sync start -- full --entities npcs,zones,objects,vendors,quests,spells,items,dict,sounds,models,previews  # 固定全量口径（sync.yml 同此）：区域等级区间读同轮生物，任务根区域与关系读同轮区域 / 实体，物体 / 商人 / 任务 / 法术写 item_sources，items 最后叠加 source_mask，dict 读同轮 items / spells / skill_lines，sounds 读同轮实体表，models 读同轮 items / creatures，previews 读同轮 items / spells / creatures 的 live id 集合
pnpm --filter @acore-wowdb/sync start -- full --entities npcs --limit 500  # 限量冒烟（守卫放开全量比对；带 --limit 时商人货架也不与源库全量比对，字典的套装 / 货币空表只告警）
pnpm --filter @acore-wowdb/sync start -- assets upload                    # 图标资产增量上传到 COS（读 .env 的 COS_* / ACORE_RES_*；按 COS manifest 增量，重跑应 uploaded=0）
pnpm --filter @acore-wowdb/sync start -- assets upload --limit 200        # 只传前 200 张待上传图标（冒烟）
pnpm --filter @acore-wowdb/sync start -- assets upload --concurrency 16   # 抓取 + 上传并发（默认 8，范围 1–32）
pnpm --filter @acore-wowdb/sync start -- assets upload --force            # 忽略 manifest 全量重传（启用 CDN 后需配合 PurgeUrlsCache）
pnpm --filter @acore-wowdb/sync start -- assets sounds upload             # 声音资产增量上传到 COS（MPQ_DIR + DBC_DIR/SoundEntries.dbc + FFMPEG_PATH + COS_*）
pnpm --filter @acore-wowdb/sync start -- assets sounds upload --limit 50   # 只传前 50 个待上传音频（冒烟）
pnpm --filter @acore-wowdb/sync start -- assets sounds upload --force      # 忽略 manifest 全量重传（含 missing 重查）
pnpm --filter @acore-wowdb/sync start -- assets models upload             # 3D 模型资产增量上传到 COS（读派生库 wowdb_models 的键 + MPQ_DIR 归档；进度记在 COS 的 wowdb/models-manifest.json）
pnpm --filter @acore-wowdb/sync start -- assets models upload --limit 30  # 只传前 30 个待上传模型对象（冒烟）
pnpm --filter @acore-wowdb/sync start -- assets models upload --force     # 忽略 manifest 全量重传（含 missing 重查）
pnpm --filter @acore-wowdb/sync start -- assets previews upload           # 生态预览图增量上传到 COS（读派生库 wowdb_previews + ACORE_RES_*；进度记在 COS 的 wowdb/previews-manifest.json）
pnpm --filter @acore-wowdb/sync start -- assets previews upload --limit 30  # 只传前 30 张待上传预览图（冒烟）
pnpm --filter @acore-wowdb/sync start -- assets previews upload --force     # 忽略 manifest 全量重传（含 missing 重查）
pnpm --filter @acore-wowdb/sync typecheck
pnpm --filter @acore-wowdb/sync test                                 # 纯内存单测
make test-integration                                                # 真实库切表集成测试
```

正式同步走 GitHub Actions `sync.yml`（`workflow_dispatch` @ self-hosted runner，手动选 staging / production；非 dry_run 先 `migrate` 幂等补表结构再 `full --entities npcs,zones,objects,vendors,quests,spells,items,dict,sounds,models,previews`，服务端不执行迁移；`sync_assets`（默认 true）时随后执行 `assets upload`，`sync_sounds`（默认 true）时执行 `assets sounds upload`——需 environment 的 `MPQ_DIR` / `DBC_DIR` 与 runner 本机 `ffmpeg`；`sync_models`（默认 true）时执行 `assets models upload`——需 `MPQ_DIR`；`sync_previews`（默认 true）时执行 `assets previews upload`——需 `ACORE_RES_*`；COS_\* / ACORE_RES_\* 为仓库级 secrets / vars，staging 与 production 共用同一个桶）。
`--target` 显式给出时版本键前缀固定为 `wowdb:<target>:`，与该环境服务端的 `REDIS_KEY_PREFIX` 对齐；
省略时 target 由 `APP_ENV` 推导、前缀取 `REDIS_KEY_PREFIX`（本地默认 `wowdb:dev:`）。

## 3. 目录结构约定（五段式 ETL）

```
src/
├── config/      # env.ts（Zod fail-fast，唯一 process.env 读取点）
├── extractors/  # 只读批量拉取 acore_world（item / loot：creature + reference + disenchant + gameobject + item + fishing 模板 / creature_template / creature 与 gameobject 刷新点 /
│                #   npc_vendor / 区域等级区间 / quest_template + quest_template_addon + zhCN locale + quest_offer_reward / quest_request_items + quest_poi + 任务起止关系 + quest_money_reward /
│                #   spell.extractor.ts：trainer + trainer_spell + creature_default_trainer + creature_template_spell + item_template 法术槽；
│                #   dict.extractor.ts：game_event + 12 个字典 DBC（ItemSet / Achievement / Achievement_Category / Achievement_Criteria / Faction / CharTitles / CurrencyTypes / CurrencyCategory / Holidays / HolidayNames / HolidayDescriptions / SpellIcon）；
│                #   live.extractor.ts：读线上 wowdb_items / wowdb_spells / wowdb_creatures / wowdb_skill_lines 做跨管道实体过滤；
│                #   sound.extractor.ts：CreatureSoundData / NPCSounds / SpellVisual / SpellVisualKit / Item / ItemSubClass / WeaponImpactSounds / WeaponSwingSounds2 / SheatheSoundLookups / SoundEntries 十个 DBC + Spell 视觉 ID + CreatureDisplayInfo，世界库 creature_template_model / creature_text；
│                #   model.extractor.ts：ItemDisplayInfo / CreatureDisplayInfo / CreatureModelData 三个 DBC + live display ids（wowdb_items / wowdb_creatures）+ 世界库 creature_template_model）+ 二进制解析 .dbc：dbc/{wdbc,layouts,dbc-source}.ts（ItemDisplayInfo / CreatureDisplayInfo / CreatureModelData / CreatureFamily /
│                #   CreatureType / AreaTable / Map / WorldMapArea / DungeonMap / Lock / LockType / ItemExtendedCost / Faction / QuestXP / QuestFactionReward / QuestInfo / QuestSort /
│                #   Spell（234 字段）+ SpellIcon / CastTimes / Duration / Range / Radius / Mechanic / DispelType / Difficulty / SkillLine / SkillLineCategory / SkillLineAbility / Talent / TalentTab / GlyphProperties /
│                #   ItemSet / Achievement / Achievement_Category / Achievement_Criteria / CharTitles / CurrencyTypes / CurrencyCategory / Holidays / HolidayNames / HolidayDescriptions，本服为 locale 展开版、仅 zhCN 有值）
├── parsers/     # 纯函数：掉落递归展开（loot.ts）、cu_flags 可见性（visibility.ts）、Lock 开启需求（lock.ts）、阵营与反应（faction.ts：FactionTemplate 反应 + Faction.dbc 基础声望归属）、套装类型（item-set.ts）、
│                #   区域等级分位数（zone-levels.ts）、刷新点投影（zone-projection.ts）、WorldMapArea 短名整理（area-name.ts）、
│                #   任务奖励口径（quest-rewards.ts：XP / 金钱 / 声望按 QuestXP.dbc 与 quest_money_reward 展开）、
│                #   法术数值口径（spell-values.ts：施法 / 冷却 / 持续 / 距离 / 效果量 / 坐骑识别 / 配方门槛）与描述变量解析（spell-text.ts：AoWoW parseText 口径）、
│                #   3D 模型解析（model.ts：M2 贴图表头 / 物品模型名与纹理槽 / 生物模型路径解析）、
│                #   生态预览图解析（preview.ts：资源目标解析 resolvePreviewTargets / image_key 与标签 / 记录构建 buildPreviewRecords）
├── builders/    # 组装业务宽表与反查表记录流（item / item-source：生物掉落 + 分解产物 + 箱子 / 容器 / 钓鱼 / 采集 / 商人来源 / creature / spawn / search-index / object / vendor / zone / quest / spell：法术域十二张表 + craft 来源 / dict：字典域八张表 + 七类检索行 / sound：声音四张表 + 关联实体过滤 / model：wowdb_models 物品与生物模型行）
├── loaders/     # 迁移（1050 / 1060 / 1061 视为幂等跳过）、scope（ITEM / NPC / ZONE / OBJECT / VENDOR / QUEST / SPELL / DICT / SOUND / MODEL / PREVIEW_SCOPE_TABLES + 各自 CARRY_OVER_OWNERS）、
│                #   carry-over（共享表按归属列带入他方行）、影子表建表/写入、质量守卫、原子 RENAME、sync_runs、Redis 版本键
├── pipelines/   # 按实体串联五段式同步管道（items / npcs / zones / objects / vendors / quests / spells / dict / sounds / models / previews .pipeline.ts，结构同构）
├── assets/      # 独立组装/资产管线：图标（不读库）icon-source.ts（acore-resouces HTTP：login / listIcons / fetchIcon，401 抛 UnauthorizedError、404 / 422 → 'missing'）、
│                #   manifest.ts（COS assets-manifest.json 的 Zod 解析 / 增量计划 planUpload / 结果合并 applyResults）、cos-uploader.ts（cos-nodejs-sdk-v5 回调 → Promise 封装，
│                #   getObject 404 → null）、assets-pipeline.ts（runAssetsUpload：登录 → 列表 → 读 manifest → 并发抓取上传 → 分批写回；mapWithConcurrency 自写并发工具）；
│                #   声音（MPQ 提取 + ffmpeg 转 OGG）：mpq.ts / sound-extractor.ts / audio-transcoder.ts / sounds-pipeline.ts；
│                #   3D 模型（读派生库 wowdb_models + MPQ 归档）：models-mpq.ts（listfile 并集 + 归档读文件）、models-pipeline.ts（键集合 → 读字节 → COS + manifest）；
│                #   生态预览图（acore-resouces HTTP）：preview-source.ts（login / listResources / listImages / fetchImage，401 抛 UnauthorizedError、404 / 422 → 'missing'、路径校验防穿越）、previews-pipeline.ts（目录去重 → 按 COS manifest 增量抓取上传 + 分批写回）
├── logger.ts    # pino 日志（输出至 stderr，保持 stdout 纯净 JSON）
└── cli.ts       # CLI 入口（migrate / full --entities / verify / assets upload / assets sounds upload / assets models upload / assets previews upload / help）
tests/
├── fixtures/    # 3.3.5a 黄金回归样本（loot-cases.json、迷你 DBC 等）
├── helpers/     # 测试构造器（wdbc-builder.ts 迷你 DBC 编码；wdbc-fixtures.ts 世界 DBC 样本：AreaTable / Map / WorldMapArea / DungeonMap / Lock / LockType；spell-fixtures.ts 法术样本；mpq-builder.ts 迷你 MPQ 夹具）
└── *.integration.test.ts  # 真实 acore_world + acore_wowdb_test 集成测试（items / npcs / quests / zones-objects-vendors / spells / dict；独立 vitest.integration.config.ts 内 PipelineSequencer 固定顺序 items → npcs → quests → zones-objects-vendors → spells → dict 后串行）
```

**依赖方向（强制）**：`parsers/` 必须是**零数据库 / 零文件 I/O 的纯函数**；只允许依赖 `@acore-wowdb/shared`、`@acore-wowdb/db` 与 mysql2/pino/zod；禁止引入 `apps/server`、`apps/web`、`apps/embed`（ESLint 静态阻断）。`assets/` 只依赖全局 `fetch` + `cos-nodejs-sdk-v5` + Node 内置模块（`node:zlib` / `node:child_process` / `node:fs`），通过 `IconSource` / `Uploader` / `SoundSource` / `AudioTranscoder` 接口注入，单测用假实现零网络零 COS。

## 4. 编码规范

### 命名约定

| 类型 | 规范 | 示例 |
|------|------|------|
| 文件 | `kebab-case.ts`；仓储/构建器可用 `<domain>.builder.ts` | `visibility.ts` |
| 纯函数 | `camelCase` 动词开头 | `classifyVisibility` |
| 记录类型 | `<Entity>Record` / `<Entity>Input` | `VisibilityInput` |

### 架构强制项（违反视为事故级）

1. **源库只读**：`acore_world` 账号只有 `SELECT`，代码中禁止出现针对源库的 `INSERT/UPDATE/DELETE/DDL`。
2. **切表必须走影子表且按实体 scope**：写入 `wowdb_*__next`，质量守卫通过后用**单条** `RENAME TABLE` 原子切换该实体的 scope 表（`ITEM / NPC / ZONE / OBJECT / VENDOR / QUEST / SPELL / DICT / SOUND / MODEL / PREVIEW_SCOPE_TABLES`，最终收敛至 `CONTENT_TABLES` 全部 39 张）；`wowdb_sys_*` 三张控制表永不参与切表。失败只 drop 影子表并记 `failed`，绝不带病切表。
3. **切换必须写 `wowdb_sys_sync_runs`**（`sync_version`、`target_env`、`status`、`dbc_fingerprint`、`stats_json`、`duration_ms`）并刷新 Redis 版本键；多实体逐实体各写一行。`started_at` / `finished_at` 必须用 `UTC_TIMESTAMP(3)` 写入（`DATETIME` 无时区，`NOW()` 会随库端 session time_zone 漂移），连接池 `timezone: 'Z'`。
4. **可见性软标记**：数据全量入库，噪音靠 `cu_flags` 屏蔽，禁止物理删除行。
5. **共享表跨 scope 必须 carry-over**（`loaders/carry-over.ts`）：`search_index` / `spawns` / `loot_index` / `item_sources` 同属多个 scope，每个管道在 `*_CARRY_OVER_OWNERS` 里声明自己重建的「归属」行（`entity_type` / `loot_type` / `(source_type, ref_type)`），其余行从线上表原样带入影子表并由守卫核对行数；新实体接入共享表时必须声明归属，不得让任一管道清空他人行。**全量顺序固定 `npcs,zones,objects,vendors,quests,spells,items,dict,sounds,models,previews`**：区域等级区间读同轮生物，任务根区域沿同轮区域上溯、关系与来源只留线上已有实体，物体 / 商人 / 任务 / 法术写 `item_sources`（法术写 `craft`），物品管道最后叠加 `source_mask`，字典管道读同轮物品 / 法术 / 专业只物化线上已有实体，声音管道读同轮生物 / 法术 / 物品只生成已有实体的关联行，模型管道读同轮物品 / 生物的 display 集合，预览图管道读同轮物品 / 法术 / 生物的 id 集合。
6. **真相源在 DBC 的名称由同步器入库**（生物类型 / 家族 / 物体开启技能 / 阵营中文名写 `detail_json`），不在 `packages/shared` 硬编码；`creature.IconName` 是 gossip 光标不是头像，NPC 头像只取 `CreatureDisplayInfo.PortraitTextureName` → `CreatureFamily.IconFile`。区域 `name_en` 在拿到 enUS AreaTable（`DBC_ENUS_DIR`）前暂取 `WorldMapArea.AreaName`（客户端短名，`parsers/area-name.ts` 只整理空白与介词大小写、不纠正拼写），`humanizeAreaName` 的用例是 golden，改动需同提交更新。
7. 解析器改动必须同步更新黄金样本（`tests/fixtures/`）与回归用例。
8. **`wowdb_loot_index` 的 `source_id` 语义随 `loot_type` 变化**：`creature` → `creature_template.entry`；`disenchant` → `item_template.DisenchantID`（即 `disenchant_loot_template.Entry`），由物品管道 `buildDisenchantLoot` 写入，不产生 `item_sources` 行；分解材料的 `source_mask` 与掉落来源**按位或**叠加（同一材料既可能掉落也可能分解获得），禁止覆盖写。
9. 日志统一 `pino`；仅 `src/cli.ts` 允许 `console`。
10. **`loot_index.source_id` 对非生物掉落的语义**：`gameobject` → `gameobject_template.entry`（箱子 / 钓鱼池 `Data1`）；`item` → 容器物品 ID（`item_loot_template` 锁盒 / 包裹）；`fishing` → 区域名 `areaId`（`fishing_loot_template`）。Lock.dbc 八组开启键只取 Type 2（技能）并经 `LOCK_TYPE_SKILL_LINES` 映射 SkillLine，一把锁多种技能取最低值，钥匙（Type 1）不计入 `req_skill_*`。
11. **质量守卫的 `limited` 口径**：CLI 带 `--limit` 时各实体只同步子集，源库全量行数比对必须跳过（`expected*: null`）；商人管道本身不限行但依赖线上物品 / 生物集合，因此 `--limit` 时同样传 `limited: true` 跳过「货架行数 ≥ 源库 98%」比对，FK / 唯一键 / 空表检查保留。法术管道同理：`limited` 时 `expectedSpells: null`，且附属表（训练师 / 配方 / 材料 / 雕文 / 坐骑）只保留线上已有物品与生物、抽样库下可能为空，空表降级为告警而非失败。字典管道同理：`limited` 时 `expected*` 全为 null，套装 / 货币依赖线上物品、抽样库下可能为空（`checkEntityTable(..., dependentOnLive = true)` 降级为告警）；全量模式下 `expectedItemSets` / `expectedCurrencies` 按 `stats_json.skipped` 的预期跳过数（空套装 / 部件全缺 / 货币物品不在线上）扣减后再比 98%。
12. **任务的可见性与关系口径**：`Flags & (TRACKING | UNAVAILABLE)` 或 `MinLevel > 80`（永不可接）的任务照常入库但 `cu_flags = EXCLUDE_FOR_LISTVIEW`（列表屏蔽、仍可直达详情），且不产生 `item_sources` 行；`wowdb_quest_relations.relation_type` 覆盖 `starter_npc` / `ender_npc` / `starter_object` / `ender_object` / `starter_item` / `prev_quest` / `prev_quest_neg`（`PrevQuestID < 0`：前置须「进行中」而非已完成）/ `next_quest` / `breadcrumb` / `exclusive_group` / `reward_item` / `reward_choice_item` / `reward_next_quest` / `provided_item` / `objective_npc` / `objective_object` / `required_item`，`ref_id` 只指向线上已有的任务与实体，缺失计数只进 `stats_json.skipped` 不算失败。
13. **法术域口径**（`SPELL_SCOPE_TABLES` 十二张）：法术分类优先级 坐骑 8 > 天赋 2 > 雕文 9 > SkillLine > 贸易技能 3 > 0；**每条法术记录与每条坐骑记录都必须各写一行 `search_index`**（守卫按 parity 核对，`spell` 的 `quality` 固定 `-1`、`sub_text` 放等级）；坐骑只认 `SPELL_EFFECT_APPLY_AURA` + 光环 78（`MOD_MOUNTED`）且 `miscValue > 0`（3.3.5a 无 `Mount.dbc`），飞行 / 地面与速度由教会它的物品所需骑术等级或裁缝 / 制皮判定；配方必须能产出线上已有物品，否则只计 `missingItemRefs` 不写行；训练师按 `creature:spell` 去重；天赋树缺失时该天赋与它的 `talent` 关系**都不入库**（关系不得悬空指向未持久化的天赋）；`wowdb_spell_relations.relation_type` 为 `item_trigger` / `item_teach`（`item_template.spelltrigger = 6`）/ `npc_cast` / `glyph` / `talent` / `trigger` / `teach`，`ref_id` 只指向线上已有实体，守卫按 `refTargets` 分表核对孤儿。
14. **字典域口径**（`DICT_SCOPE_TABLES` 九张，`dict.pipeline.ts`）：套装只物化线上已有部件（`items_json.pieces`）与加成法术（`bonuses_json`，取线上 `wowdb_spells` 的名称 / 图标 / 已解析描述），`class_mask` 为部件 `allowable_class_mask` 按位或（任一全职业即全职业），类型按 `parsers/item-set.ts`（专业 > PvP 名称 > 节日名称 > 团队 ≥5 件且最高装等 ≥76 > 副本 ≥3 件 > 其他）；成就 `name_zh` 取标题 → 描述 → `成就 #ID` 占位，`flags & 1`（计数器 / 统计页）与无声望条阵营（`reputationListId ≤ 0`）只在 **search_index** 落 `EXCLUDE_FOR_LISTVIEW`，实体表保留全量；`prev_achievement_id` 只在 `superceded` 指向已有成就时落值，`referredAchievement` 不在成就表的标准只计 `orphanCriteria`；阵营 `side` 由 `parsers/faction.ts` 的 `resolveFactionSide`（按种族取最后一个命中槽位的基础声望，敌对 < -3000）推导；头衔女性名为空时回退男性名，`%s` 占位原样保留；货币名称 / 图标 / 描述取线上物品，`CurrencyCategory` 未命中时 `category_id = NULL`；事件 `occurence` / `length` 分钟 ×60 落 `detail_json`，`name_zh` 取 HolidayNames zhCN、无节日时回退英文 `description`；**每条套装 / 成就 / 阵营 / 头衔 / 货币 / 事件记录与线上每行 `wowdb_skill_lines` 都必须各写一行 `search_index`**（守卫按 parity 核对，`skill` 行与线上专业表行数对齐），`quality` 固定 `-1`；DBC 指纹 `DT:<ItemSet 16 位>,misc:<其余 11 文件 24 位>`，源库锚点 `game_event=<行数>`。
15. **图标资产管线口径**（`assets/`，CLI `assets upload`）：上传**整库**（acore-resouces `/api/preview/icons` 列表，约 25.8k）而非派生库子集，对象键 `<COS_PREFIX>/icons/<name>.webp`、`Content-Type: image/webp`、`Cache-Control: public, max-age=31536000, immutable`；进度唯一真相是 COS 的 `<COS_PREFIX>/assets-manifest.json`（`{version:1, updatedAt, icons, missing}`），增量 = 列表 ∖ (icons ∪ missing)，**本地不保存任何进度**；失败语义：404 / 422 → `missing` 永不重试，网络 / 5xx / COS 错误 → `failed` 并 `exitCode = 1`，成功项每 500 张写回 manifest 可续跑；401 只重登一次并重试一次（共享同一个登录 promise，禁止风暴）；图标名经 `assertIconName` 校验（拒绝空 / `/\` / 控制字符）再 `encodeURIComponent`，防路径穿越；`cos-nodejs-sdk-v5` 的 `.promise()` 类型是假的，**必须走回调封装**；该命令不读任何数据库，`COS_*` / `ACORE_RES_*` 缺省不影响其他子命令，但 `cmdAssets` 内二次 `min(1)` 校验 fail-fast。
16. **声音域口径**（`SOUND_SCOPE_TABLES` 四张，`sounds.pipeline.ts`）：四张表均由声音管道独占、无共享表（`SOUND_CARRY_OVER_OWNERS = {}`）。`wowdb_sounds` 全量写 SoundEntries（`files_json` 为 `[{slot, path, key}]`，key 经 shared `soundAudioKey` 全局唯一）；`wowdb_creature_sounds` 合并 CreatureSoundData 活动（含 `source='sound_data'`）、CreatureDisplayInfo.NPCSoundID → NPCSounds 的 greeting / farewell / angry（`source='npcs_sounds'`）与 `creature_text.Sound`（`source='creature_text'`，`activity=''`），每 CreatureID 取 `creature_template_model` 最小 Idx 的 display；`wowdb_spell_sounds` 由 Spell.SpellVisualID_1/2 → SpellVisual 14 个 kit 槽 → SpellVisualKit.SoundID 映射为 activity（precast / cast / impact / state / statedone / channel / casterimpact / targetimpact / missiletargeting / instantarea / impactarea / persistentarea / missile / animation）；`wowdb_item_sounds` 由 ItemSubClass 的 WeaponSwingSize + WeaponImpactSounds（impact）+ WeaponSwingSounds2（swing）+ SheatheSoundLookups（sheath / unsheathe）+ SoundType 9 启发式（pickup / putdown）；三类关联只保留线上已有生物 / 法术 / 物品（缺失只进 `stats_json.skipped`）；质量守卫 `checkEntityTable('wowdb_sounds', ..., 'name')` + 三张关系表 `checkKeyedTable`（唯一键 + 孤儿外键）；`--limit` 时 `expectedSounds: null`。
17. **声音资产管线口径**（CLI `assets sounds upload`）：枚举路径来自 `DBC_DIR/SoundEntries.dbc`（按 `soundAudioKey` 去重，同键多路径按出现顺序尝试），经 `MPQ_DIR` 下所有 `.MPQ` 归档（last-wins，大小写不敏感）读原始 wav / mp3（仅未压缩与 zlib 扇区），`FFMPEG_PATH`（默认 `ffmpeg`）转 Ogg Opus `-b:a 96k`（stdin / stdout 管道，不经临时文件），上传 `<COS_PREFIX>/sounds/<key>.ogg`（`audio/ogg`、`public, max-age=31536000, immutable`）；进度唯一真相是 COS 的 `<COS_PREFIX>/sounds-manifest.json`（`{version:1, updatedAt, sounds, missing}`）：MPQ 全部候选路径读不到 → `missing` 永久跳过（`--force` 才重查），网络 / ffmpeg / COS 错误不入 manifest、计 `failed` 且退出码 1；每 500 个写回一次；需要 `COS_*` + `MPQ_DIR` + `DBC_DIR` + `FFMPEG_PATH`，不读任何数据库；`MPQ_DIR` 必须放在非 TCC 保护目录（自托管 runner 由 launchd 启动，读 `~/Downloads` 会卡在 macOS 授权弹窗上永久挂起，staging 用 `~/Workspace/wow-classic-data`）。
18. **3D 模型域口径**（`MODEL_SCOPE_TABLES` 一张，`models.pipeline.ts`）：`wowdb_models (kind, display_id)` 唯一，`textures_json` 为 `[{slot, key}]`（slot = M2 贴图槽序号，key 为不带扩展名的小写 `/` 路径键，客户端拼 `.m2` / `.skin` / `.blp`）；物品模型由 `ItemDisplayInfo.ModelName_1/2` 匹配 `item/objectcomponents/**/*.m2`（精确主干 → `<base>_<3 字母>` 变体，优先 `hum` / `huf`），纹理槽 type 0 取文件名、type 2 按序消费 `ModelTexture_1/2` 拼同目录 `<modelDir>/<name>.blp`；生物模型由 `CreatureDisplayInfo → CreatureModelData.ModelPath` 解析 `creature/<path>.m2` + `<path>00.skin`（`ExtendedDisplayInfoID != 0` 为角色模型，跳过），纹理槽 type 11/12/13 按序消费 `TextureVariation_1..3`；未能解析的纹理槽直接跳过；`--limit` 时 `expectedModels: null`，质量守卫 `checkKeyedTable('wowdb_models', ['kind','display_id'], [])`。
19. **3D 模型资产管线口径**（CLI `assets models upload`）：待传键集合来自派生库 `wowdb_models`（`m2_key`、`skin_key`、`textures_json[].key` 并集，不读 DBC），经 `MPQ_DIR` 归档读取原始字节（`<key>.m2` / `.skin` / `.blp`），上传 `<COS_PREFIX>/models/<key>.<ext>`（`application/octet-stream`、`public, max-age=31536000, immutable`）；进度唯一真相是 COS 的 `<COS_PREFIX>/models-manifest.json`（`{version:1, updatedAt, models, missing}`，`models` 为已上传键的排序字符串数组）：MPQ 读不到 → `missing` 永久跳过（`--force` 才重查），网络 / COS 错误不入 manifest、计 `failed` 且退出码 1，每 500 个写回一次；需要 `COS_*` + `MPQ_DIR` 与派生库连接（`WOWDB_MYSQL_*`）。
20. **生态预览图域口径**（`PREVIEW_SCOPE_TABLES` 一张，`previews.pipeline.ts`）：表 `wowdb_previews (entity_kind, entity_id, image_key)` 唯一，`entity_kind` ∈ item / npc / spell，`source_kind` ∈ mount / pet / npc；资源来自 acore-resouces `GET /api/resources/{kind}`（分页 100，目标优先级 `dbc.item.id` → `item_template.entry` / `creature_template.entry`；item 与 npc 目标都按 order item → npc → spell 展开并只保留线上已有实体），图片来自 `GET /api/resources/{kind}/{id}/assets` 的 `image_files`，仅保留 png / gif / jpeg / webp；`image_key = <source_kind>/<sha1(relative_path)[0:20]><ext>`（小写扩展名），`label` 取文件名去扩展名（截断 255）；管道不读 DBC / MPQ，只并行拉三个资源列表 + 读线上 `wowdb_items / wowdb_spells / wowdb_creatures` id 集合；质量守卫 `checkKeyedTable('wowdb_previews', ['entity_kind','entity_id','image_key'], [])` 并核对三类 `entity_id` 孤儿数为 0（无源库全量行数比对，`--limit` 只截断选中资源子集）；`ACORE_RES_*` 仅该实体与预览图资产命令需要。
21. **生态预览图资产管线口径**（CLI `assets previews upload`）：待传目录来自派生库 `wowdb_previews`（按 `image_key` 去重升序，首次出现的 `source_path / media_type` 为准），经 `PreviewSource.fetchImage` 下载原始字节，上传 `<COS_PREFIX>/previews/<image_key>`（`Content-Type` 取行内 `media_type`、`public, max-age=86400`）；进度唯一真相是 COS 的 `<COS_PREFIX>/previews-manifest.json`（`{version:1, updatedAt, previews, missing}`）：源端 404 / 422 → `missing` 永久跳过（`--force` 才重查），网络 / 401 / COS 错误不入 manifest、计 `failed` 且退出码 1，每 500 个写回一次；`relative_path` 经 `assertPreviewPath` 校验（拒绝绝对路径、反斜杠、控制字符、空段 / `.` / `..`）后逐段 `encodeURIComponent`；401 只重登一次并重试（共享登录 promise）；需要 `COS_*` + `ACORE_RES_*` 与派生库连接（`WOWDB_MYSQL_*`）。

## 5. 测试规范

- `parsers/` 纯函数单测**就近放置**（`src/parsers/*.test.ts`），表驱动 `it.each`，用例描述「当 <前置条件> 时应 <预期结果>」。
- 依赖数据库 / DBC 文件的验证放 `tests/*.integration.test.ts`，需先 `make dev-up`。
- `assets/` 单测同样就近（图标：`manifest.test.ts` / `icon-source.test.ts` / `assets-pipeline.test.ts`；声音：`mpq.test.ts`（`tests/helpers/mpq-builder.ts` 自造夹具）/ `sound-extractor.test.ts` / `audio-transcoder.test.ts` / `sounds-pipeline.test.ts`；模型：`models-pipeline.test.ts` + `parsers/model.test.ts` / `builders/model.builder.test.ts`；预览图：`preview-source.test.ts` / `previews-pipeline.test.ts` / `parsers/preview.test.ts`），**零网络零 COS**：`fetchFn` 注入假 fetch（按 `decodeURIComponent(pathname)` 路由）、`Uploader` / `IconSource` / `SoundSource` / `AudioTranscoder` / `ModelObjectSource` / `PreviewImageFetcher` 用内存假实现；真实 COS 的验证用本地 `assets upload --limit` / `assets sounds upload --limit` / `assets models upload --limit` / `assets previews upload --limit` 冒烟。
- 黄金样本（掉落、法术、坐标、任务 DAG、可见性）变更必须随解析逻辑同提交。

## 6. 任务完成后检查清单

1. `pnpm --filter @acore-wowdb/sync typecheck`
2. `pnpm --filter @acore-wowdb/sync test`
3. 新增/修改表结构时同步 `packages/db`（DDL + `schema.ts` + `tables.ts`）与 `docs/arch/02`
4. 确认未引入对源库的写操作，且未把同步器代码带进生产镜像（`docker/Dockerfile` 仅构建 shared/db/web/embed/server）
