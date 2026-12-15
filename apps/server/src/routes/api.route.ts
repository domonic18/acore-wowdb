import { Router, type IRouter } from 'express';

import { itemsRouter } from './items.route.js';
import { npcsRouter } from './npcs.route.js';
import { searchRouter } from './search.route.js';
import { siteRouter } from './site.route.js';
import { tooltipRouter } from './tooltip.route.js';

export const apiRouter: IRouter = Router();

apiRouter.use(siteRouter);
apiRouter.use(itemsRouter);
apiRouter.use(npcsRouter);
apiRouter.use(searchRouter);
apiRouter.use(tooltipRouter);
