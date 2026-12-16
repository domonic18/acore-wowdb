import { itemListQuerySchema, paginationQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';
import { z } from 'zod';

import * as dictService from '../services/dict.service.js';
import * as itemService from '../services/item.service.js';
import * as questService from '../services/quest.service.js';
import * as spellService from '../services/spell.service.js';

const positiveIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, '物品 ID 必须为正整数')
  .transform(Number);

export const itemsRouter: IRouter = Router();

itemsRouter.get('/items', async (req, res) => {
  const query = itemListQuerySchema.parse(req.query);
  const result = await itemService.listItems(query);
  res.json(result);
});

itemsRouter.get('/items/:id', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const item = await itemService.getItemDetail(id);
  res.json(item);
});

itemsRouter.get('/items/:id/sources', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const sources = await itemService.getItemSources(id, pagination);
  res.json(sources);
});

itemsRouter.get('/items/:id/same-model', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const items = await itemService.getSameModelItems(id);
  res.json({ items });
});

itemsRouter.get('/items/:id/item-set', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await dictService.getItemSetForItem(id));
});

itemsRouter.get('/items/:id/disenchant', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const items = await itemService.getItemDisenchantDrops(id);
  res.json({ items });
});

itemsRouter.get('/items/:id/vendors', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const vendors = await itemService.getItemVendors(id, pagination);
  res.json(vendors);
});

itemsRouter.get('/items/:id/contained-in', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const containers = await itemService.getItemContainedIn(id, pagination);
  res.json(containers);
});

itemsRouter.get('/items/:id/quests', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await questService.getItemQuests(id));
});

itemsRouter.get('/items/:id/recipes', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await spellService.getItemRecipes(id));
});

itemsRouter.get('/items/:id/spells', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await spellService.getItemSpells(id));
});
