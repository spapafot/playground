import { Hono } from 'hono';
import { compress } from 'hono/compress';
import type { Ec2Context } from '../ec2-context.js';
import { createInstanceTypesService } from './instance-types-service.js';

export function createInstanceTypesRoutes(clients: Ec2Context) {
  const service = createInstanceTypesService(clients.ec2);
  // The full list is about 2 MB of JSON and compresses to a small fraction of that
  return new Hono().get('/', compress(), async (context) =>
    context.json(await service.listInstanceTypes()),
  );
}
