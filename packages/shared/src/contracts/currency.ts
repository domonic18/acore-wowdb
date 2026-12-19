import { z } from 'zod';

import { optionalInt, paginationQuerySchema } from './common.js';

export const currencyListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  /** CurrencyCategory.dbc ID */
  category: optionalInt(1, 255),
});
export type CurrencyListQuery = z.infer<typeof currencyListQuerySchema>;

const nonNegative = z.number().int().min(0);

export const currencySummarySchema = z.object({
  id: z.number().int().positive(),
  /** 货币对应的物品 ID（CurrencyTypes.dbc ItemID） */
  itemId: nonNegative,
  categoryId: nonNegative.nullable(),
  categoryNameZh: z.string().default(''),
  categoryNameEn: z.string().default(''),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  icon: z.string(),
  descriptionZh: z.string().nullable(),
});
export type CurrencySummary = z.infer<typeof currencySummarySchema>;

export const currencyDetailSchema = currencySummarySchema;
export type CurrencyDetail = z.infer<typeof currencyDetailSchema>;
