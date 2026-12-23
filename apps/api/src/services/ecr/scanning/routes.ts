import { Hono } from 'hono';
import type { ScanningService } from './scanning-service.js';

export function createScanningRoutes(service: ScanningService) {
  return new Hono()
    .get('/repositories/:name/scan-settings', async (context) =>
      context.json({ scanSettings: await service.getScanSettings(context.req.param('name')) }),
    )
    .get('/repositories/:name/images/:digest/scan', async (context) =>
      context.json({
        scan: await service.getScan(context.req.param('name'), context.req.param('digest')),
      }),
    )
    .post('/repositories/:name/images/:digest/scan', async (context) => {
      await service.startScan(context.req.param('name'), context.req.param('digest'));
      return context.body(null, 204);
    });
}
