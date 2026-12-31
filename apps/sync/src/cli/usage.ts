import { DBC_LAYOUTS } from '../extractors/dbc/layouts.js';
import { FULL_ENTITY_ORDER } from '../pipelines/entities.js';

export const USAGE = `wowdb-sync — 离线 ETL 同步器

用法：
  wowdb-sync migrate                                   按序应用 packages/db/migrations/*.sql（幂等）
  wowdb-sync full [--entities items,npcs,zones,objects,vendors,quests,spells,dict,models,previews] [--limit N] [--target staging|production]
                                                       全量同步：影子表 → 质量守卫 → 原子切表 → 刷新版本
  wowdb-sync verify [--target staging|production]      只读校验派生库 / sync_runs / Redis 版本一致性
  wowdb-sync dbc list                                   列出同步器实际读取的 ${DBC_LAYOUTS.length} 个 DBC 布局（name / fieldCount / recordSize）与当前 DBC_DIR（零数据库 / 零网络）
  wowdb-sync dbc check [--dir <path>]                   逐布局校验目录内 <name>.dbc 存在且与 3.3.5.12340 布局一致；默认 DBC_DIR，有问题退出码 1
  wowdb-sync dbc extract [--client <mpqDir>] [--out <dir>] [--overwrite]
                                                       从 3.3.5a 客户端 Data 目录的 MPQ 归档提取 ${DBC_LAYOUTS.length} 个 DBC（后加载归档优先）到目录，默认 MPQ_DIR → DBC_DIR；已存在跳过，--overwrite 重写
  wowdb-sync assets upload [--concurrency 8] [--limit N] [--force]
                                                       上传图标整库到资产落盘出口（按 manifest 增量，--force 全量重传）；
                                                       图标源按 ICON_SOURCE：acore-res（acore-resouces HTTP）/ mpq（MPQ_DIR 归档 BLP → WebP）
  wowdb-sync assets maps upload [--concurrency 8] [--limit N] [--force]
                                                       读 DBC_DIR WorldMapArea / DungeonMap + MPQ_DIR 地图贴图，拼图后 ffmpeg 转 PNG 上传（按 manifest 增量）
  wowdb-sync assets models upload [--concurrency 8] [--limit N] [--force]
                                                       读派生库 wowdb_models 的键 + MPQ_DIR 归档，M2 / SKIN / BLP 上传（按 manifest 增量）
  wowdb-sync assets previews upload [--concurrency 8] [--limit N] [--force]
                                                       读派生库 wowdb_previews 的图片键 + acore-resouces 预览图，上传（按 manifest 增量）
  wowdb-sync help                                      显示本帮助

--entities 按给定顺序逐实体执行，各自独立影子表 / 守卫 / 切表 / sync_run / 版本键；
未重建的 entity_type 检索行与其他归属的共享表行由 carry-over 保留，单独跑一方不会清空另一方。
全量口径固定 ${FULL_ENTITY_ORDER.join(',')}：区域等级区间读同轮生物，任务根区域读同轮区域，
法术读同轮生物与物品写 craft 来源，物体 / 商人 / 任务 / 法术写 item_sources，物品的 source_mask 由 items 管道最后叠加各来源，
字典（套装 / 成就 / 阵营 / 头衔 / 货币 / 事件）读同轮物品 / 法术 / 专业并只物化线上已有实体，因此 items 与 dict 都排在最后；
3D 模型（wowdb_models）读三个模型 DBC + 线上物品 / 生物 display 集合 + MPQ_DIR 文件索引，排在最后；
生态预览图（wowdb_previews）读 acore-resouces 的 mount / pet / npc 资源与预览图并只挂线上已有物品 / NPC / 法术，排在最后。

--target 显式给出时，Redis 版本键前缀固定为 wowdb:<target>:（与该环境服务端 REDIS_KEY_PREFIX 对齐）；
省略时 target 由 APP_ENV 推导、前缀取 REDIS_KEY_PREFIX（本地开发默认 wowdb:dev:）。

环境变量见 .env.example（ACORE_WORLD_MYSQL_* / WOWDB_PG_URL / REDIS_URL / DBC_DIR / MPQ_DIR；dbc 子命令只读本地文件、不连数据库与网络；
四条资产管线的落盘出口按 ASSETS_SINK：cos（默认，需 COS_*）/ s3（S3 兼容对象存储，需 S3_*）/ local（LOCAL_ASSETS_DIR 目录，键 = <COS_PREFIX>/… 子路径）；
assets upload 的图标源按 ICON_SOURCE：acore-res（默认，需 ACORE_RES_*）/ mpq（需 MPQ_DIR，BLP 经 sharp 转 WebP）；
assets maps upload 另需 MPQ_DIR / DBC_DIR / FFMPEG_PATH；assets models upload 另需 MPQ_DIR + 派生库连接；
assets previews upload 另需 ACORE_RES_* + 派生库连接；进度记在落盘出口的 <前缀>/{assets,maps,models,previews}-manifest.json）。
`;

export function printUsage(): void {
  console.log(USAGE);
}

export function printUnknownCommand(command: string): void {
  console.error(`未知子命令：${command}\n\n${USAGE}`);
}
