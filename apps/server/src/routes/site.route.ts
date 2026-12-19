import { Router, type IRouter } from 'express';

import * as siteService from '../services/site.service.js';

export const siteRouter: IRouter = Router();

siteRouter.get('/site', async (_req, res) => {
  res.json(await siteService.getSiteMeta());
});
