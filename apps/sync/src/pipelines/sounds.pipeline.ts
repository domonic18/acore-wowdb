import type { SoundsTable } from '@acore-wowdb/db';
import type { Logger } from 'pino';

import {
  buildSoundRecords,
  type CreatureSoundRecord,
  type ItemSoundRecord,
  type SpellSoundRecord,
} from '../builders/sound.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractLiveEntityIds } from '../extractors/live.extractor.js';
import {
  extractCreatureModelDisplays,
  extractCreatureTextSounds,
  extractSoundDbcTables,
  type SoundExtractionResult,
} from '../extractors/sound.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { carryOverCounts, insertCarryOver, readCarryOver } from '../loaders/carry-over.js';
import { runQualityGate, type QualityGateResult } from '../loaders/quality-gate.js';
import { SOUND_CARRY_OVER_OWNERS, SOUND_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { dropShadowTables, recreateShadowTables } from '../loaders/shadow-tables.js';
import {
  buildSyncVersion,
  finishSyncRun,
  insertSyncRun,
  type TargetEnv,
} from '../loaders/sync-runs.js';
import { switchShadowTables } from '../loaders/switch.js';
import type { WowDbClient } from '../loaders/target-db.js';
import { publishSyncVersion } from '../loaders/version-key.js';
import { QualityGateError } from './items.pipeline.js';

const SOUND_COLUMNS = [
  'id',
  'sound_type',
  'name',
  'directory_base',
  'volume',
  'flags',
  'min_distance',
  'distance_cutoff',
  'files_json',
] as const satisfies readonly (keyof SoundsTable)[];

const CREATURE_SOUND_COLUMNS = [
  'creature_id',
  'sound_id',
  'activity',
  'source',
] as const satisfies readonly (keyof CreatureSoundRecord)[];

const SPELL_SOUND_COLUMNS = [
  'spell_id',
  'sound_id',
  'activity',
] as const satisfies readonly (keyof SpellSoundRecord)[];

const ITEM_SOUND_COLUMNS = [
  'item_id',
  'sound_id',
  'activity',
] as const satisfies readonly (keyof ItemSoundRecord)[];

export interface SoundsSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
  /** 抽样条数（仅 wowdb_sounds 按 ID 升序取前 N 条），仅本地验证；带 limit 时守卫不与 DBC 全量比对 */
  readonly limit?: number;
}

export interface SoundsSyncResult {
  readonly runId: number;
  readonly syncVersion: string;
  readonly gate: QualityGateResult;
  readonly durationMs: number;
  readonly redisPublished: boolean;
  readonly stats: Readonly<Record<string, unknown>>;
}

function byId<T extends { readonly id: number }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => a.id - b.id);
}

/**
 * 声音域端到端同步：12 个 DBC（含 Spell.dbc 的视觉 ID）+ 源库 creature_template_model /
 * creature_text → 全部 SoundEntries + 仅线上已有生物 / 法术 / 物品的关联行 →
 * 影子表写入（4 张表）→ 质量守卫 → 原子切表。
 * 四张表均为声音管道独占，无共享表 carry-over；失败时删除影子表并标记 failed，绝不切表。
 */
export async function runSoundsSync(
  worldDb: WorldDbClient,
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: SoundsSyncOptions,
  log: Logger,
): Promise<SoundsSyncResult> {
  const startedAt = Date.now();
  const limited = options.limit !== undefined;
  const limit = options.limit ?? 0;

  const [dbc, creatureDisplays, creatureTextSounds] = await Promise.all([
    extractSoundDbcTables(dbcSource),
    extractCreatureModelDisplays(worldDb),
    extractCreatureTextSounds(worldDb),
  ]);
  // 源库锚点取两张世界小表的抽取行数：任一行增删都会改变 sync_version（DBC 变更由指纹覆盖）
  const sourceAnchor = `creature_model=${creatureDisplays.size};creature_text_sounds=${creatureTextSounds.length}`;
  let tables = dbc.tables;
  if (limited) {
    tables = {
      ...dbc.tables,
      soundEntries: byId(dbc.tables.soundEntries).slice(0, limit),
    };
  }
  const extraction: SoundExtractionResult = {
    tables,
    dbcFingerprint: dbc.dbcFingerprint,
    sourceCounts: dbc.sourceCounts,
  };
  log.info(
    {
      sounds: extraction.tables.soundEntries.length,
      creatureDisplays: creatureDisplays.size,
      creatureTextSounds: creatureTextSounds.length,
    },
    '声音抽取完成',
  );

  const syncVersion = buildSyncVersion(sourceAnchor, extraction.dbcFingerprint);
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: sourceAnchor,
    dbcFingerprint: extraction.dbcFingerprint,
  });

  try {
    const [liveCreatureIds, liveSpellIds, liveItemIds] = await Promise.all([
      extractLiveEntityIds(wowDb, 'wowdb_creatures'),
      extractLiveEntityIds(wowDb, 'wowdb_spells'),
      extractLiveEntityIds(wowDb, 'wowdb_items'),
    ]);
    const built = buildSoundRecords(
      {
        tables: extraction.tables,
        creatureDisplays,
        creatureTextSounds,
      },
      { liveCreatureIds, liveSpellIds, liveItemIds },
    );
    log.info(
      {
        sounds: built.sounds.length,
        creatureSounds: built.creatureSounds.length,
        spellSounds: built.spellSounds.length,
        itemSounds: built.itemSounds.length,
        skipped: built.skipped,
      },
      '声音构建完成',
    );

    const carryOver = await readCarryOver(wowDb, SOUND_CARRY_OVER_OWNERS);

    await recreateShadowTables(wowDb, SOUND_SCOPE_TABLES);
    const insertedSounds = await wowDb.insertMany(
      shadowName('wowdb_sounds'),
      SOUND_COLUMNS,
      built.sounds,
    );
    const insertedCreatureSounds = await wowDb.insertMany(
      shadowName('wowdb_creature_sounds'),
      CREATURE_SOUND_COLUMNS,
      built.creatureSounds,
    );
    const insertedSpellSounds = await wowDb.insertMany(
      shadowName('wowdb_spell_sounds'),
      SPELL_SOUND_COLUMNS,
      built.spellSounds,
    );
    const insertedItemSounds = await wowDb.insertMany(
      shadowName('wowdb_item_sounds'),
      ITEM_SOUND_COLUMNS,
      built.itemSounds,
    );
    await insertCarryOver(wowDb, carryOver);
    log.info(
      {
        sounds: insertedSounds,
        creatureSounds: insertedCreatureSounds,
        spellSounds: insertedSpellSounds,
        itemSounds: insertedItemSounds,
      },
      '影子表写入完成',
    );

    const gate = await runQualityGate(wowDb, {
      expectedItems: null,
      expectedCreatures: null,
      expectedSounds: limited ? null : extraction.sourceCounts.sounds,
      limited,
      tables: SOUND_SCOPE_TABLES,
      carryOverCounts: carryOverCounts(carryOver),
    });
    for (const warning of gate.warnings) log.warn(warning);
    if (!gate.passed) throw new QualityGateError(gate.errors);

    await switchShadowTables(wowDb, SOUND_SCOPE_TABLES);
    log.info({ tables: SOUND_SCOPE_TABLES }, '原子切表完成');

    const redisPublished = await publishSyncVersion(
      options.redisUrl,
      options.redisKeyPrefix,
      syncVersion,
    );

    const durationMs = Date.now() - startedAt;
    const stats = {
      ...gate.metrics,
      skipped: built.skipped,
      warnings: gate.warnings,
      redisPublished,
      limited,
    };
    await finishSyncRun(wowDb, runId, { status: 'succeeded', statsJson: stats, durationMs });
    log.info({ syncVersion, runId, durationMs, redisPublished }, '声音同步成功');

    return { runId, syncVersion, gate, durationMs, redisPublished, stats };
  } catch (error) {
    await dropShadowTables(wowDb, SOUND_SCOPE_TABLES).catch((cleanupError: unknown) => {
      log.error({ err: cleanupError }, '清理影子表失败');
    });
    const durationMs = Date.now() - startedAt;
    await finishSyncRun(wowDb, runId, {
      status: 'failed',
      statsJson: { error: error instanceof Error ? error.message : String(error), limited },
      durationMs,
    }).catch((updateError: unknown) => {
      log.error({ err: updateError }, '更新 sync_run 状态失败');
    });
    throw error;
  }
}
