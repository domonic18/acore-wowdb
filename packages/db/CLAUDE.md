# @acore-wowdb/db — Claude Code AI 上下文

> 本目录规则是对仓库根 [CLAUDE.md](../../CLAUDE.md) 的补充，通用规则以根文件为准。

## 1. 定位 / 技术栈

- **定位**：派生库 Schema 的**单一真相源**——42 张表的 DDL、Kysely 强类型定义与权威表清单；不承载任何业务逻辑、查询编排与连接管理。
- **技术栈**：TypeScript 5.9（NodeNext ESM）+ Kysely 0.29（仅类型）；SQL 手写维护于 `migrations/`；构建产物 `dist/`（`tsc`）。

## 2. 开发命令

```bash
pnpm --filter @acore-wowdb/db build      # tsc 产出 dist
pnpm --filter @acore-wowdb/db typecheck  # 含就近单测的类型检查
pnpm --filter @acore-wowdb/db test       # DDL ↔ 表清单一致性单测
```

迁移执行不在本包内：由 `apps/server` / `apps/sync` 读取 `migrations/*.sql` 按文件名顺序应用。

## 3. 目录结构约定

```
migrations/
├── 001_content_tables.sql   # 32 张业务表（参与原子 RENAME TABLE 切表）；新建库一步到位的完整列集（第 33 张 wowdb_achievement_categories 由 008 创建，第 34–37 张 wowdb_sounds / wowdb_creature_sounds / wowdb_spell_sounds / wowdb_item_sounds 由 009 创建，第 38 张 wowdb_models 由 010 创建，第 39 张 wowdb_previews 由 011 创建）
├── 002_sys_tables.sql       # 3 张控制表（独立持久维护，绝不切表）
├── 003_creature_icon.sql    # M1a-2 增量：仅 ALTER TABLE wowdb_creatures ADD COLUMN icon / display_id
├── 004_search_index_name_en.sql  # 阶段 1a 增量：仅 ADD INDEX idx_name_en（联想按英文名前缀匹配；影子表 CREATE … LIKE 自动复制）
├── 005_creature_side.sql    # 阶段 2 增量：仅 ALTER TABLE wowdb_creatures ADD COLUMN side（0 中立 / 1 联盟 / 2 部落 / 3 双方，由 faction_template 推导）
├── 006_quests.sql           # 阶段 3 增量：wowdb_quests.zone_id 根区域列 + wowdb_quest_relations.relation_type 末尾追加 7 项
├── 007_spells.sql           # 阶段 4 增量：wowdb_spells.mechanic / dispel_type、wowdb_trainers.trainer_type / requirement / req_abilities_json / greeting_zh、wowdb_spell_relations.relation_type 末尾追加 item_teach / trigger / teach
├── 008_dicts.sql            # 阶段 5 增量：CREATE wowdb_achievement_categories + wowdb_skill_lines / wowdb_currencies 补分类名列 + wowdb_search_index.entity_type 末尾追加 event / skill
├── 009_sounds.sql           # 阶段 7 增量：CREATE wowdb_sounds / wowdb_creature_sounds / wowdb_spell_sounds / wowdb_item_sounds（4 张声音表；声音域已全站下线，表与迁移文件保留为不再写入的遗留表，不 DROP、无管道重建、不参与切表）
├── 010_models.sql           # 阶段 8 增量：CREATE wowdb_models（1 张 3D 模型表）
├── 011_previews.sql         # 阶段 9 增量：CREATE wowdb_previews（1 张生态预览图表）
└── 012_zone_disabled.sql    # 运营反馈增量：仅 ALTER TABLE wowdb_zones ADD COLUMN disabled（核心 disables 表 MAP 行 + mod-keep-out 封禁，列表标注「未开放」）
src/
├── schema.ts   # 42 个 Kysely 表接口 + Database 聚合类型
├── tables.ts   # CONTENT_TABLES / SYS_TABLES / 影子表名等权威清单
├── index.ts    # 唯一对外出口 + 编译期表清单一致性守卫
└── *.test.ts   # 就近单测
```

**增量列变更约定**：已建库不会重跑 `001`（`CREATE TABLE IF NOT EXISTS` 命中 1050 即跳过），因此新增列必须同时改两处——`001` 补列（新库一步到位）+ 新编号的纯 `ALTER TABLE` 文件（老库增量）；`apps/sync` 的 `migrate` 把 1050 / 1060 / 1061（表 / 列 / 索引已存在）视为幂等跳过。**新增表只在增量文件里 `CREATE TABLE`**（如 `008` 的 `wowdb_achievement_categories`），`001` 不重复声明、仅改头注释的合计数——`tables.test.ts` 按 `^CREATE TABLE` 扫描全部迁移文件断言恰好 42 张，重复声明会多算；索引增量同样要在 `001` 的 `CREATE TABLE` 内补齐 `KEY`。

**依赖方向（强制）**：运行时依赖仅 `kysely`（类型用途）；禁止引入任何 `apps/*` 包、mysql2、ioredis、React、Express（ESLint 静态阻断）。

## 4. 编码规范

### 命名约定

| 对象 | 规范 | 示例 |
|------|------|------|
| 业务表 | `wowdb_<复数蛇形>` | `wowdb_item_sources` |
| 控制表 | `wowdb_sys_<蛇形>` | `wowdb_sys_mcp_tokens` |
| 主键 | 统一 `id`；天然法术标识用 `spell_id` | `wowdb_mounts.spell_id` |
| 外键 | `<单数实体名>_id` | `item_id`、`achievement_id` |
| 字段 | 全小写 `snake_case` | `name_zh`、`drop_chance` |
| 索引 | `uk_` / `idx_` / `ft_` 前缀 | `uk_sync_version`、`idx_filter` |
| TS 接口 | `<单数实体>Table` | `ItemsTable` |

### 类型映射（连接池必须开启 `decimalNumbers: true`）

| MySQL | TypeScript |
|-------|-----------|
| `DECIMAL` / `FLOAT` | `number` |
| `JSON` | `JsonValue \| null` |
| `DATETIME(3)` | `Date` |
| `TINYINT(1)` | `number` |
| `AUTO_INCREMENT` | `Generated<number>` |
| 可空列 | 显式 `\| null` |

### 架构强制项（违反视为事故级）

1. **DDL 与 `src/schema.ts` 必须同时改**：新增表 / 字段时，`migrations/*.sql`、`schema.ts`、`tables.ts` 三处同提交；`src/index.ts` 的编译期守卫与 `tables.test.ts` 会拦漏改。
2. **39 / 3 的划分不可模糊**：业务表才参与原子切表，控制表（`wowdb_sys_*`）永不进入 `CONTENT_TABLES`。
3. 键列（主键、外键、过滤维度）一律 `NOT NULL`；可选外键显式 `NULL` 并在 TS 侧标 `| null`。
4. 新增索引必须写明用途注释或对应查询场景，禁止无查询依据的“预防性索引”。
5. 枚举值统一用 MySQL `ENUM` 并在 TS 侧写成字符串字面量联合类型，禁止用魔法数字。

## 5. 测试规范

- 单测**就近放置**（`src/**/*.test.ts`），纯文件解析 + 纯内存断言，零数据库连接。
- 必测不变量：表数量（39 / 3 / 42）、DDL 与清单集合相等、前缀规则、索引命名前缀、引擎与字符集、影子表命名。
- 新增表后必须跑 `pnpm --filter @acore-wowdb/db test`，红灯即视为 DDL 未同步。

## 6. 任务完成后检查清单

1. `pnpm --filter @acore-wowdb/db typecheck`
2. `pnpm --filter @acore-wowdb/db test`
3. 确认消费方（`apps/server` 查询、`apps/sync` 写入）已同步字段变更
4. 表结构变更需在 `docs/arch/02-数据库与同步架构设计.md` 留痕（新增表 / 字段的语义与来源 DBC）
