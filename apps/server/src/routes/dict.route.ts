import {
  achievementListQuerySchema,
  currencyListQuerySchema,
  eventListQuerySchema,
  factionListQuerySchema,
  itemSetListQuerySchema,
  positiveIdParamSchema,
  skillListQuerySchema,
  titleListQuerySchema,
} from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';

import * as dictService from '../services/dict.service.js';

const itemSetIdSchema = positiveIdParamSchema('套装');
const achievementIdSchema = positiveIdParamSchema('成就');
const factionIdSchema = positiveIdParamSchema('阵营');
const skillIdSchema = positiveIdParamSchema('专业');
const eventIdSchema = positiveIdParamSchema('事件');
const titleIdSchema = positiveIdParamSchema('头衔');
const currencyIdSchema = positiveIdParamSchema('货币');

export const dictRouter: IRouter = Router();

dictRouter.get('/item-sets', async (req, res) => {
  const query = itemSetListQuerySchema.parse(req.query);
  res.json(await dictService.listItemSets(query));
});

dictRouter.get('/item-sets/:id', async (req, res) => {
  const id = itemSetIdSchema.parse(req.params.id);
  res.json(await dictService.getItemSetDetail(id));
});

// 分类树注册在 '/achievements/:id' 之前，否则会被 :id 吞掉
dictRouter.get('/achievements/categories', async (_req, res) => {
  res.json({ categories: await dictService.getAchievementCategories() });
});

dictRouter.get('/achievements', async (req, res) => {
  const query = achievementListQuerySchema.parse(req.query);
  res.json(await dictService.listAchievements(query));
});

dictRouter.get('/achievements/:id', async (req, res) => {
  const id = achievementIdSchema.parse(req.params.id);
  res.json(await dictService.getAchievementDetail(id));
});

dictRouter.get('/factions', async (req, res) => {
  const query = factionListQuerySchema.parse(req.query);
  res.json(await dictService.listFactions(query));
});

dictRouter.get('/factions/:id', async (req, res) => {
  const id = factionIdSchema.parse(req.params.id);
  res.json(await dictService.getFactionDetail(id));
});

dictRouter.get('/skills', async (req, res) => {
  const query = skillListQuerySchema.parse(req.query);
  res.json(await dictService.listSkills(query));
});

// 与成就分类同理：注册在 '/skills/:id' 之前
dictRouter.get('/skills/categories', async (_req, res) => {
  res.json({ categories: await dictService.getSkillCategories() });
});

dictRouter.get('/skills/:id', async (req, res) => {
  const id = skillIdSchema.parse(req.params.id);
  res.json(await dictService.getSkillDetail(id));
});

dictRouter.get('/events', async (req, res) => {
  const query = eventListQuerySchema.parse(req.query);
  res.json(await dictService.listEvents(query));
});

dictRouter.get('/events/:id', async (req, res) => {
  const id = eventIdSchema.parse(req.params.id);
  res.json(await dictService.getEventDetail(id));
});

dictRouter.get('/titles', async (req, res) => {
  const query = titleListQuerySchema.parse(req.query);
  res.json(await dictService.listTitles(query));
});

dictRouter.get('/titles/:id', async (req, res) => {
  const id = titleIdSchema.parse(req.params.id);
  res.json(await dictService.getTitleDetail(id));
});

dictRouter.get('/currencies', async (req, res) => {
  const query = currencyListQuerySchema.parse(req.query);
  res.json(await dictService.listCurrencies(query));
});

dictRouter.get('/currencies/categories', async (_req, res) => {
  res.json({ categories: await dictService.getCurrencyCategories() });
});

dictRouter.get('/currencies/:id', async (req, res) => {
  const id = currencyIdSchema.parse(req.params.id);
  res.json(await dictService.getCurrencyDetail(id));
});
