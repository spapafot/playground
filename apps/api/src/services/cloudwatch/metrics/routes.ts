import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { BASIC_STATISTICS, isStatistic } from './metric-statistics.js';
import type { MetricsService } from './metrics-service.js';

/** GetMetricData accepts these high-resolution periods and any multiple of 60 seconds. */
const HIGH_RESOLUTION_PERIODS = [1, 5, 10, 20, 30];
const SECONDS_PER_MINUTE = 60;
/** The most queries one GetMetricData call takes. */
const MAX_QUERIES = 500;
const MAX_DIMENSIONS = 30;
const MAX_NAME_LENGTH = 255;
/** GetMetricData ids start with a lower-case letter. */
const QUERY_ID_PATTERN = /^[a-z][a-zA-Z0-9_]*$/;

export const metricStatistic = z.string().refine(isStatistic, {
  message: `Statistic must be one of ${BASIC_STATISTICS.join(', ')} or a percentile such as p90`,
});

export const metricDimensions = z
  .array(
    z.object({
      name: z.string().min(1).max(MAX_NAME_LENGTH),
      value: z.string().min(1).max(MAX_NAME_LENGTH),
    }),
  )
  .max(MAX_DIMENSIONS);

const metricDataPeriod = z
  .number()
  .int()
  .positive()
  .refine(
    (period) => HIGH_RESOLUTION_PERIODS.includes(period) || period % SECONDS_PER_MINUTE === 0,
    { message: 'Period must be 1, 5, 10, 20, 30 or a multiple of 60 seconds' },
  );

const metricDataSchema = z
  .object({
    startTime: z.iso.datetime({ offset: true }).transform((text) => new Date(text)),
    endTime: z.iso.datetime({ offset: true }).transform((text) => new Date(text)),
    queries: z
      .array(
        z.object({
          id: z.string().regex(QUERY_ID_PATTERN, 'Ids start with a lower-case letter'),
          namespace: z.string().min(1).max(MAX_NAME_LENGTH),
          metricName: z.string().min(1).max(MAX_NAME_LENGTH),
          dimensions: metricDimensions,
          stat: metricStatistic,
          period: metricDataPeriod,
          label: z.string().min(1).optional(),
        }),
      )
      .min(1)
      .max(MAX_QUERIES),
  })
  .refine((input) => input.startTime < input.endTime, {
    message: 'startTime must be before endTime',
    path: ['startTime'],
  });

const listMetricsQuery = z.object({ namespace: z.string().min(1).optional() });

export function createMetricsRoutes(service: MetricsService) {
  return new Hono()
    .get('/metrics', validate('query', listMetricsQuery), async (context) =>
      context.json({ metrics: await service.listMetrics(context.req.valid('query').namespace) }),
    )
    .post('/metric-data', validate('json', metricDataSchema), async (context) =>
      context.json({ results: await service.getMetricData(context.req.valid('json')) }),
    );
}
