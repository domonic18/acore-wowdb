import {
  paginationQuerySchema,
  positiveIdParamSchema,
  zoneListQuerySchema,
} from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';

import * as zoneService from '../services/zone.service.js';

const zoneIdSchema = positiveIdParamSchema('区域');

export const zonesRouter: IRouter = Router();

zonesRouter.get('/zones', async (req, res) => {
  const query = zoneListQuerySchema.parse(req.query);
  const result = await zoneService.listZones(query);
  res.json(result);
});

zonesRouter.get('/zones/:id', async (req, res) => {
  const id = zoneIdSchema.parse(req.params.id);
  const zone = await zoneService.getZoneDetail(id);
  res.json(zone);
});

zonesRouter.get('/zones/:id/creatures', async (req, res) => {
  const id = zoneIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const creatures = await zoneService.getZoneCreatures(id, pagination);
  res.json(creatures);
});

zonesRouter.get('/zones/:id/objects', async (req, res) => {
  const id = zoneIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const objects = await zoneService.getZoneObjects(id, pagination);
  res.json(objects);
});
