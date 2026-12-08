import { z } from 'zod';
import type { MetricWindow } from './metric-data.js';

const WHOLE_NUMBER_PATTERN = /^\d+$/;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
/** One day at one-minute periods; the console's time ranges stay far below it. */
const MAX_POINTS_PER_METRIC = 1440;

/** Epoch milliseconds as query text, the way the logs routes take times. */
const wholeNumberText = z
  .string()
  .regex(WHOLE_NUMBER_PATTERN, 'Expected a whole number')
  .transform(Number);

/** The query of every metrics route: a window in epoch milliseconds and a period in seconds. */
export const metricsQuerySchema = z
  .object({
    startTime: wholeNumberText,
    endTime: wholeNumberText,
    // CloudWatch keeps the service metrics Playground graphs at one-minute resolution or coarser
    period: wholeNumberText.pipe(z.number().min(SECONDS_PER_MINUTE).multipleOf(SECONDS_PER_MINUTE)),
  })
  .refine((query) => query.endTime > query.startTime, {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  })
  .refine(
    (query) =>
      (query.endTime - query.startTime) / (query.period * MS_PER_SECOND) <= MAX_POINTS_PER_METRIC,
    { message: 'Choose a longer period for this time range', path: ['period'] },
  );

export function toMetricWindow(query: z.infer<typeof metricsQuerySchema>): MetricWindow {
  return {
    startTime: new Date(query.startTime),
    endTime: new Date(query.endTime),
    period: query.period,
  };
}
