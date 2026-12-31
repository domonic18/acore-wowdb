import { Router, type IRouter } from 'express';

import { createIpRateLimiter } from '../middleware/rate-limit.js';
import { peekSystemConfig } from '../services/system-config.service.js';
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
// beacon 有独立上限；其余只读 API 共用一道 PG 前置闸，配置为 0 时热关闭。
apiRouter.use(createIpRateLimiter({ domain: 'api', rpm: () => peekSystemConfig().apiIpRpm }));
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
