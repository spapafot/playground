import { Hono } from 'hono';
import type { KinesisService } from './kinesis-service.js';

export function createKinesisRoutes(service: KinesisService): Hono {
  return new Hono().get('/streams', async (context) =>
    context.json({ streams: await service.listDataStreams() }),
  );
}
