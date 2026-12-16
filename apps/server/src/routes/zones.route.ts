import { paginationQuerySchema, zoneListQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';
import { z } from 'zod';

import * as zoneService from '../services/zone.service.js';

const positiveIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, '区域 ID 必须为正整数')
  .transform(Number);

export const zonesRouter: IRouter = Router();

zonesRouter.get('/zones', async (req, res) => {
  const query = zoneListQuerySchema.parse(req.query);
  const result = await zoneService.listZones(query);
  res.json(result);
});

zonesRouter.get('/zones/:id', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const zone = await zoneService.getZoneDetail(id);
  res.json(zone);
});

zonesRouter.get('/zones/:id/creatures', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const creatures = await zoneService.getZoneCreatures(id, pagination);
  res.json(creatures);
});

zonesRouter.get('/zones/:id/objects', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const objects = await zoneService.getZoneObjects(id, pagination);
  res.json(objects);
});
