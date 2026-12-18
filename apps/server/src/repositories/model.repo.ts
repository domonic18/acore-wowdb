import type { JsonValue } from '@acore-wowdb/db';
import { modelTexturesSchema, type EntityModel, type ModelKind } from '@acore-wowdb/shared';

import { getDb } from '../db/kysely.js';
import { parseJsonLoose } from './sql-helpers.js';

export interface ModelRow {
  readonly m2_key: string;
  readonly skin_key: string;
  readonly textures_json: JsonValue;
}

export function toEntityModel(row: ModelRow): EntityModel {
  return {
    m2Key: row.m2_key,
    skinKey: row.skin_key,
    textures: modelTexturesSchema.parse(parseJsonLoose(row.textures_json) ?? []),
  };
}

export async function findModel(kind: ModelKind, displayId: number): Promise<EntityModel | null> {
  const row = await getDb()
    .selectFrom('wowdb_models')
    .select(['m2_key', 'skin_key', 'textures_json'])
    .where('kind', '=', kind)
    .where('display_id', '=', displayId)
    .executeTakeFirst();
  return row ? toEntityModel(row) : null;
}
