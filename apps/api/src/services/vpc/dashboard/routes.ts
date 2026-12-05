import { Hono } from 'hono';
import type { VpcContext } from '../vpc-context.js';
import { getDashboardResources } from './dashboard-service.js';

/** GET /api/vpc/dashboard: the "Resources by Region" counters. */
export function createDashboardRoutes(context: VpcContext) {
  return new Hono().get('/', async (request) =>
    request.json({ resources: await getDashboardResources(context.ec2()) }),
  );
}
