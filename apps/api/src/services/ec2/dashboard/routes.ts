import { Hono } from 'hono';
import type { Ec2Context } from '../ec2-context.js';
import { createDashboardService } from './dashboard-service.js';

/** Mounted at /api/ec2/dashboard: the EC2 Dashboard's resource counts and account attributes. */
export function createDashboardRoutes(clients: Ec2Context) {
  const service = createDashboardService(clients);
  return new Hono()
    .get('/', async (context) =>
      context.json({ resourceCounts: await service.getResourceCounts() }),
    )
    .get('/account-attributes', async (context) =>
      context.json({ accountAttributes: await service.getAccountAttributes() }),
    );
}
