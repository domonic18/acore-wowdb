import { searchKeywordQuerySchema, searchQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';

import * as searchService from '../services/search.service.js';

export const searchRouter: IRouter = Router();

searchRouter.get('/search', async (req, res) => {
  const query = searchQuerySchema.parse(req.query);
  const result = await searchService.searchEntities(query);
  res.json(result);
});

searchRouter.get('/search/suggest', async (req, res) => {
  const query = searchKeywordQuerySchema.parse(req.query);
  const suggestions = await searchService.suggest(query);
  res.json({ suggestions });
});

searchRouter.get('/search/overview', async (req, res) => {
  const query = searchKeywordQuerySchema.parse(req.query);
  const groups = await searchService.overview(query);
  res.json({ groups });
});
