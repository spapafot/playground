import { Hono } from 'hono';
import type { HealthChecksService } from './health-checks-service.js';

export function createHealthCheckRoutes(service: HealthChecksService) {
  return new Hono().get('/health-checks', async (context) =>
    context.json({ healthChecks: await service.listHealthChecks() }),
  );
}
