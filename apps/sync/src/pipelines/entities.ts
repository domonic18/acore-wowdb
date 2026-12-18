/** CLI `full --entities` 支持的全部实体（顺序即校验失败时的提示顺序） */
export const SYNC_ENTITIES = [
  'items',
  'npcs',
  'zones',
  'objects',
  'vendors',
  'quests',
  'spells',
  'dict',
  'models',
  'previews',
] as const;

export type SyncEntity = (typeof SYNC_ENTITIES)[number];

/** 固定全量同步顺序（跨实体依赖见 sync CLAUDE.md §4.5；契约测试绑定 .github/workflows/sync.yml） */
export const FULL_ENTITY_ORDER = [
  'npcs',
  'zones',
  'objects',
  'vendors',
  'quests',
  'spells',
  'items',
  'dict',
  'models',
  'previews',
] as const satisfies readonly SyncEntity[];
