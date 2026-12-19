import { sql } from 'kysely';

import { getDb } from '../db/kysely.js';

export interface SystemConfigRow {
  readonly key: string;
  readonly value: string;
  readonly isSecret: boolean;
  readonly updatedBy: string;
  readonly updatedAt: Date;
}

const CONFIG_COLUMNS = [
  'config_key',
  'config_value',
  'is_secret',
  'updated_by',
  'updated_at',
] as const;

type ConfigSelectRow = {
  config_key: string;
  config_value: string;
  is_secret: boolean;
  updated_by: string;
  updated_at: Date;
};

function mapConfigRow(row: ConfigSelectRow): SystemConfigRow {
  return {
    key: row.config_key,
    value: row.config_value,
    isSecret: row.is_secret,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

export async function listSystemConfigRows(): Promise<SystemConfigRow[]> {
  const rows = await getDb()
    .selectFrom('wowdb_sys_config')
    .select(CONFIG_COLUMNS)
    .orderBy('config_key')
    .execute();
  return rows.map(mapConfigRow);
}

export interface UpsertSystemConfigInput {
  readonly key: string;
  readonly value: string;
  readonly isSecret: boolean;
  readonly updatedBy: string;
}

export async function upsertSystemConfigRow(
  input: UpsertSystemConfigInput,
): Promise<SystemConfigRow> {
  const row = await getDb()
    .insertInto('wowdb_sys_config')
    .values({
      config_key: input.key,
      config_value: input.value,
      is_secret: input.isSecret,
      updated_by: input.updatedBy,
      updated_at: sql<Date>`now()`,
    })
    .onConflict((oc) =>
      oc.column('config_key').doUpdateSet({
        config_value: input.value,
        is_secret: input.isSecret,
        updated_by: input.updatedBy,
        updated_at: sql<Date>`now()`,
      }),
    )
    .returning(CONFIG_COLUMNS)
    .executeTakeFirstOrThrow();
  return mapConfigRow(row);
}

export async function deleteSystemConfigRow(key: string): Promise<boolean> {
  const result = await getDb()
    .deleteFrom('wowdb_sys_config')
    .where('config_key', '=', key)
    .executeTakeFirst();
  return Number(result.numDeletedRows) > 0;
}
