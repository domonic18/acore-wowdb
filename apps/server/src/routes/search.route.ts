import { searchQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';

import * as itemService from '../services/item.service.js';

export const searchRouter: IRouter = Router();

searchRouter.get('/search', async (req, res) => {
  const query = searchQuerySchema.parse(req.query);
  const result = await itemService.searchEntities(query);
  res.json(result);
});
