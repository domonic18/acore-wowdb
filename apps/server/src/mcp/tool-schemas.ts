import {
  ITEM_SIDES,
  ITEM_SORT_VALUES,
  MCP_LIMITS,
  MOUNT_SORT_VALUES,
  PAGINATION,
  mcpLootDifficultySchema,
  mcpLootTypeSchema,
  mcpMountSourceTypeSchema,
  mcpMountTypeSchema,
  mcpSearchTypeSchema,
  NPC_SORT_VALUES,
} from '@acore-wowdb/shared';
import { z } from 'zod';

import { AppError } from '../errors/app-error.js';

const positiveInt = z.number().int().positive();
const pageField = z.number().int().min(1).optional();
const pageSizeField = z.number().int().min(1).max(PAGINATION.maxPageSize).optional();

export const searchDatabaseInputSchema = z.object({
  q: z.string().trim().min(1).max(100),
  types: z.array(mcpSearchTypeSchema).min(1).max(10).optional(),
  includeHidden: z.boolean().optional(),
  limit: z.number().int().min(1).max(MCP_LIMITS.searchMax).optional(),
});

export const getItemInputSchema = z.object({
  id: positiveInt,
  include: z
    .array(z.enum(['tooltip', 'sources', 'usedIn', 'set', 'sameModel']))
    .min(1)
    .max(5)
    .optional(),
});

export const listItemsInputSchema = z.object({
  q: z.string().trim().min(1).max(50).optional(),
  class: z.number().int().min(0).max(16).optional(),
  subclass: z.array(z.number().int().min(0).max(31)).max(16).optional(),
  glyphType: z.union([z.literal(1), z.literal(2)]).optional(),
  quality: z.array(z.number().int().min(0).max(7)).max(8).optional(),
  slot: z.array(z.number().int().min(0).max(28)).max(29).optional(),
  bonding: z.number().int().min(0).max(5).optional(),
  minIlvl: z.number().int().min(0).max(999).optional(),
  maxIlvl: z.number().int().min(0).max(999).optional(),
  minReqLevel: z.number().int().min(0).max(80).optional(),
  maxReqLevel: z.number().int().min(0).max(80).optional(),
  side: z.enum(ITEM_SIDES).optional(),
  sort: z.enum(ITEM_SORT_VALUES).optional(),
  page: pageField,
  pageSize: pageSizeField,
});

export const getItemSourcesInputSchema = z.object({
  itemId: positiveInt,
});

export const getItemSetInputSchema = z.object({
  id: positiveInt.optional(),
  q: z.string().trim().min(1).max(50).optional(),
});

export const listRecipesInputSchema = z.object({
  skillLine: z.string().trim().min(1).max(50).optional(),
  productQ: z.string().trim().min(1).max(50).optional(),
  reagentItemId: positiveInt.optional(),
  minSkill: z.number().int().min(0).max(450).optional(),
  maxSkill: z.number().int().min(0).max(450).optional(),
  minItemLevel: z.number().int().min(0).max(999).optional(),
  page: pageField,
  pageSize: pageSizeField,
});

export const getQuestInputSchema = z.object({
  id: positiveInt,
  includeChain: z.boolean().optional(),
});

export const listQuestsInputSchema = z.object({
  q: z.string().trim().min(1).max(50).optional(),
  zoneId: positiveInt.optional(),
  side: z.enum(['alliance', 'horde', 'both']).optional(),
  minLevel: z.number().int().min(0).max(80).optional(),
  maxLevel: z.number().int().min(0).max(80).optional(),
  questType: z.string().trim().min(1).max(30).optional(),
  starterNpcId: positiveInt.optional(),
  rewardItemId: positiveInt.optional(),
  page: pageField,
  pageSize: pageSizeField,
});

export const listMountsInputSchema = z.object({
  q: z.string().trim().min(1).max(50).optional(),
  mountType: mcpMountTypeSchema.optional(),
  sourceType: mcpMountSourceTypeSchema.optional(),
  side: z.enum(ITEM_SIDES).optional(),
  sort: z.enum(MOUNT_SORT_VALUES).optional(),
  page: pageField,
  pageSize: pageSizeField,
});

export const getMountInputSchema = z.object({
  itemId: positiveInt.optional(),
  spellId: positiveInt.optional(),
});

export const getNpcInputSchema = z.object({
  id: positiveInt,
  include: z
    .array(z.enum(['drops', 'sells', 'trains', 'quests', 'spells', 'spawns']))
    .min(1)
    .max(6)
    .optional(),
});

const NPC_FUNCTION_VALUES = [
  'vendor',
  'trainer',
  'questgiver',
  'repair',
  'flight',
  'innkeeper',
  'banker',
  'auctioneer',
  'stable',
  'mailbox',
] as const;

export const listNpcsInputSchema = z.object({
  q: z.string().trim().min(1).max(50).optional(),
  zoneId: positiveInt.optional(),
  type: z.number().int().min(0).max(13).optional(),
  family: z.number().int().min(0).max(255).optional(),
  rank: z.number().int().min(0).max(5).optional(),
  minLevel: z.number().int().min(1).max(255).optional(),
  maxLevel: z.number().int().min(1).max(255).optional(),
  isBoss: z.boolean().optional(),
  side: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  function: z.enum(NPC_FUNCTION_VALUES).optional(),
  sort: z.enum(NPC_SORT_VALUES).optional(),
  page: pageField,
  pageSize: pageSizeField,
});

export const getZoneInputSchema = z.object({
  zoneId: positiveInt.optional(),
  mapId: z.number().int().min(0).max(65535).optional(),
  include: z
    .array(z.enum(['bosses', 'drops', 'quests']))
    .min(1)
    .max(3)
    .optional(),
});

export const getLootTableInputSchema = z.object({
  lootType: mcpLootTypeSchema,
  sourceId: positiveInt,
  difficulty: mcpLootDifficultySchema.optional(),
  minQuality: z.number().int().min(0).max(6).optional(),
  minChance: z.number().min(0).max(100).optional(),
  page: pageField,
  pageSize: z.number().int().min(1).max(MCP_LIMITS.lootPageMax).optional(),
});

export const getSpellInputSchema = z.object({
  id: positiveInt,
});

export const getObjectInputSchema = z.object({
  id: positiveInt,
  include: z
    .array(z.enum(['loot', 'spawns']))
    .min(1)
    .max(2)
    .optional(),
});

export const getAchievementInputSchema = z.object({
  id: positiveInt,
});

export const getSyncStatusInputSchema = z.object({});

export function requireExactlyOneField(
  input: object,
  keys: readonly string[],
  message: string,
): void {
  const record = input as Record<string, unknown>;
  const provided = keys.filter((key) => record[key] !== undefined);
  if (provided.length !== 1) {
    throw AppError.invalidParams(message);
  }
}

export function requireAtLeastOneField(
  input: object,
  keys: readonly string[],
  message: string,
): void {
  const record = input as Record<string, unknown>;
  if (!keys.some((key) => record[key] !== undefined)) {
    throw AppError.invalidParams(message);
  }
}
