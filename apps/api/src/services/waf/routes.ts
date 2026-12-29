import { Hono } from 'hono';
import type { WafService } from './waf-service.js';

export function createWafRoutes(service: WafService): Hono {
  return new Hono().get('/web-acls', async (context) =>
    context.json({ webAcls: await service.listWebAcls() }),
  );
}
