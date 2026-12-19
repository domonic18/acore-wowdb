import {
  entityPreviewSchema,
  type EntityPreview,
  type PreviewEntityKind,
} from '@acore-wowdb/shared';

import { getDb } from '../db/kysely.js';

export interface PreviewRow {
  readonly image_key: string;
  readonly media_type: string;
  readonly label: string;
}

export function toEntityPreview(row: PreviewRow): EntityPreview {
  return entityPreviewSchema.parse({
    key: row.image_key,
    mediaType: row.media_type,
    label: row.label,
  });
}

export async function findPreviews(
  entityKind: PreviewEntityKind,
  entityId: number,
): Promise<EntityPreview[]> {
  const rows = await getDb()
    .selectFrom('wowdb_previews')
    .select(['image_key', 'media_type', 'label'])
    .where('entity_kind', '=', entityKind)
    .where('entity_id', '=', entityId)
    .orderBy('sort_order', 'asc')
    .orderBy('id', 'asc')
    .execute();
  return rows.map(toEntityPreview);
}
