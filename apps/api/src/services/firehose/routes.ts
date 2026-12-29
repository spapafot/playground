import { Hono } from 'hono';
import type { FirehoseService } from './firehose-service.js';

export function createFirehoseRoutes(service: FirehoseService): Hono {
  return new Hono().get('/streams', async (context) =>
    context.json({ streams: await service.listFirehoseStreams() }),
  );
}
