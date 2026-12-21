import { Router, type IRouter } from 'express';

import { beaconRouter } from './beacon.route.js';
import { dictRouter } from './dict.route.js';
import { itemsRouter } from './items.route.js';
import { mountsRouter } from './mounts.route.js';
import { npcsRouter } from './npcs.route.js';
import { objectsRouter } from './objects.route.js';
import { questsRouter } from './quests.route.js';
import { searchRouter } from './search.route.js';
import { siteRouter } from './site.route.js';
import { spellsRouter } from './spells.route.js';
import { tooltipRouter } from './tooltip.route.js';
import { zonesRouter } from './zones.route.js';

export const apiRouter: IRouter = Router();

apiRouter.use(beaconRouter);
apiRouter.use(siteRouter);
apiRouter.use(itemsRouter);
apiRouter.use(npcsRouter);
apiRouter.use(zonesRouter);
apiRouter.use(objectsRouter);
apiRouter.use(questsRouter);
apiRouter.use(spellsRouter);
apiRouter.use(mountsRouter);
apiRouter.use(dictRouter);
apiRouter.use(searchRouter);
apiRouter.use(tooltipRouter);
