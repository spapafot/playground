import { Hono } from 'hono';
import type { IamService } from '../iam-service.js';

export function createAccountRoutes(service: IamService): Hono {
  const routes = new Hono();
  routes.get('/summary', async (context) =>
    context.json({ summary: await service.getAccountSummary() }),
  );
  return routes;
}
