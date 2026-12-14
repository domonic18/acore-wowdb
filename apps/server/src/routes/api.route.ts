import { Router, type IRouter } from 'express';

import { itemsRouter } from './items.route.js';
import { searchRouter } from './search.route.js';
import { tooltipRouter } from './tooltip.route.js';

export const apiRouter: IRouter = Router();

apiRouter.use(itemsRouter);
apiRouter.use(searchRouter);
apiRouter.use(tooltipRouter);
