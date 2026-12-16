import type { JsonValue, SoundsTable } from '@acore-wowdb/db';
import {
  soundFilesSchema,
  type EntitySound,
  type PaginatedResult,
  type SoundDetail,
  type SoundFile,
  type SoundItemRef,
  type SoundListQuery,
  type SoundNpcRef,
  type SoundSpellRef,
  type SoundSummary,
} from '@acore-wowdb/shared';
import type { Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { parseJsonLoose } from './dict.repo.js';
import { escapeLike } from './item.repo.js';

export type SoundEntityKind = 'npc' | 'spell' | 'item';

export function parseSoundFiles(raw: JsonValue | null): SoundFile[] {
  return soundFilesSchema.parse(parseJsonLoose(raw) ?? []);
}

export function toSoundSummary(row: Selectable<SoundsTable>): SoundSummary {
  return {
    id: row.id,
    soundType: row.sound_type,
    name: row.name,
    directoryBase: row.directory_base ?? '',
    files: parseSoundFiles(row.files_json),
  };
}

export interface EntitySoundRow {
  readonly id: number;
  readonly name: string;
  readonly sound_type: number;
  readonly files_json: JsonValue;
  readonly activity: string;
  readonly source: string;
}

export function toEntitySound(row: EntitySoundRow): EntitySound {
  return {
    soundId: row.id,
    name: row.name,
    soundType: row.sound_type,
    activity: row.activity,
    source: row.source,
    files: parseSoundFiles(row.files_json),
  };
}

const SORT_COLUMNS: Record<
  SoundListQuery['sort'],
  { column: 'id' | 'name'; direction: 'asc' | 'desc' }
> = {
  id: { column: 'id', direction: 'asc' },
  '-id': { column: 'id', direction: 'desc' },
  name: { column: 'name', direction: 'asc' },
  '-name': { column: 'name', direction: 'desc' },
};

export async function listSounds(query: SoundListQuery): Promise<PaginatedResult<SoundSummary>> {
  let base = getDb().selectFrom('wowdb_sounds');

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [eb('name', 'like', likePattern)];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  if (query.type !== undefined) base = base.where('sound_type', '=', query.type);

  const sortSpec = SORT_COLUMNS[query.sort];
  const offset = (query.page - 1) * query.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll()
      .orderBy(sortSpec.column, sortSpec.direction)
      .orderBy('id', 'asc')
      .limit(query.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toSoundSummary),
  };
}

export async function findSoundById(id: number): Promise<SoundDetail | null> {
  const db = getDb();
  const [row, npcRows, spellRows, itemRows] = await Promise.all([
    db.selectFrom('wowdb_sounds').selectAll().where('id', '=', id).executeTakeFirst(),
    db
      .selectFrom('wowdb_creature_sounds as rel')
      .innerJoin('wowdb_creatures as entity', 'entity.id', 'rel.creature_id')
      .select([
        'entity.id as id',
        'entity.name_zh as name_zh',
        'entity.name_en as name_en',
        'entity.sub_name_zh as sub_name_zh',
        'entity.rank_type as rank_type',
        'rel.activity as activity',
        'rel.source as source',
      ])
      .where('rel.sound_id', '=', id)
      .orderBy('entity.id', 'asc')
      .orderBy('rel.activity', 'asc')
      .orderBy('rel.source', 'asc')
      .limit(100)
      .execute(),
    db
      .selectFrom('wowdb_spell_sounds as rel')
      .innerJoin('wowdb_spells as entity', 'entity.id', 'rel.spell_id')
      .select([
        'entity.id as id',
        'entity.name_zh as name_zh',
        'entity.name_en as name_en',
        'entity.rank_zh as rank_zh',
        'entity.icon as icon',
        'entity.school_mask as school_mask',
        'rel.activity as activity',
      ])
      .where('rel.sound_id', '=', id)
      .orderBy('entity.id', 'asc')
      .orderBy('rel.activity', 'asc')
      .limit(100)
      .execute(),
    db
      .selectFrom('wowdb_item_sounds as rel')
      .innerJoin('wowdb_items as entity', 'entity.id', 'rel.item_id')
      .select([
        'entity.id as id',
        'entity.name_zh as name_zh',
        'entity.name_en as name_en',
        'entity.icon as icon',
        'entity.quality as quality',
        'rel.activity as activity',
      ])
      .where('rel.sound_id', '=', id)
      .orderBy('entity.id', 'asc')
      .orderBy('rel.activity', 'asc')
      .limit(100)
      .execute(),
  ]);
  if (!row) return null;

  const npcs: SoundNpcRef[] = npcRows.map((npc) => ({
    id: npc.id,
    nameZh: npc.name_zh,
    nameEn: npc.name_en,
    subNameZh: npc.sub_name_zh,
    rankType: npc.rank_type,
    activity: npc.activity,
    source: npc.source,
  }));
  const spells: SoundSpellRef[] = spellRows.map((spell) => ({
    id: spell.id,
    nameZh: spell.name_zh,
    nameEn: spell.name_en,
    rankZh: spell.rank_zh,
    icon: spell.icon,
    schoolMask: spell.school_mask,
    activity: spell.activity,
  }));
  const items: SoundItemRef[] = itemRows.map((item) => ({
    id: item.id,
    nameZh: item.name_zh,
    nameEn: item.name_en,
    icon: item.icon,
    quality: item.quality,
    activity: item.activity,
  }));

  return {
    ...toSoundSummary(row),
    volume: row.volume,
    flags: Number(row.flags),
    minDistance: row.min_distance,
    distanceCutoff: row.distance_cutoff,
    npcs,
    spells,
    items,
  };
}

export async function findEntitySounds(kind: SoundEntityKind, id: number): Promise<EntitySound[]> {
  const db = getDb();
  if (kind === 'npc') {
    const rows = await db
      .selectFrom('wowdb_creature_sounds as rel')
      .innerJoin('wowdb_sounds as sound', 'sound.id', 'rel.sound_id')
      .select([
        'sound.id as id',
        'sound.name as name',
        'sound.sound_type as sound_type',
        'sound.files_json as files_json',
        'rel.activity as activity',
        'rel.source as source',
      ])
      .where('rel.creature_id', '=', id)
      .orderBy('sound.id', 'asc')
      .orderBy('rel.activity', 'asc')
      .orderBy('rel.source', 'asc')
      .execute();
    return rows.map(toEntitySound);
  }
  if (kind === 'spell') {
    const rows = await db
      .selectFrom('wowdb_spell_sounds as rel')
      .innerJoin('wowdb_sounds as sound', 'sound.id', 'rel.sound_id')
      .select([
        'sound.id as id',
        'sound.name as name',
        'sound.sound_type as sound_type',
        'sound.files_json as files_json',
        'rel.activity as activity',
      ])
      .where('rel.spell_id', '=', id)
      .orderBy('sound.id', 'asc')
      .orderBy('rel.activity', 'asc')
      .execute();
    return rows.map((row) => toEntitySound({ ...row, source: '' }));
  }
  const rows = await db
    .selectFrom('wowdb_item_sounds as rel')
    .innerJoin('wowdb_sounds as sound', 'sound.id', 'rel.sound_id')
    .select([
      'sound.id as id',
      'sound.name as name',
      'sound.sound_type as sound_type',
      'sound.files_json as files_json',
      'rel.activity as activity',
    ])
    .where('rel.item_id', '=', id)
    .orderBy('sound.id', 'asc')
    .orderBy('rel.activity', 'asc')
    .execute();
  return rows.map((row) => toEntitySound({ ...row, source: '' }));
}
