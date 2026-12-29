import { Hono } from 'hono';
import type { CloudFrontService } from './cloudfront-service.js';

export function createCloudFrontRoutes(service: CloudFrontService): Hono {
  return new Hono().get('/distributions', async (context) =>
    context.json({ distributions: await service.listDistributions() }),
  );
}
