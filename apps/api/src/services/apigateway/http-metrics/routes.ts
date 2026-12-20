import { Hono } from 'hono';
import { z } from 'zod';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import { validate } from '../../../validation.js';
import type { HttpMetricsService } from './http-metrics-service.js';

export const HTTP_STAGE_METRICS_PATH = '/http-apis/:apiId/stages/:stageName/metrics';

const stageParams = z.object({ apiId: z.string().min(1), stageName: z.string().min(1) });

export function createHttpMetricsRoutes(service: HttpMetricsService) {
  return new Hono().get(
    '/',
    validate('param', stageParams),
    validate('query', metricsQuerySchema),
    async (context) => {
      const { apiId, stageName } = context.req.valid('param');
      const metrics = await service.getStageMetrics(
        apiId,
        stageName,
        toMetricWindow(context.req.valid('query')),
      );
      return context.json({ metrics });
    },
  );
}
