import { StandardUnit } from '@aws-sdk/client-cloudwatch-logs';
import { z } from 'zod';

const MAX_FILTER_NAME_LENGTH = 512;
const MAX_FILTER_PATTERN_LENGTH = 1024;
const MAX_METRIC_NAME_LENGTH = 255;
const MAX_METRIC_VALUE_LENGTH = 100;
const MAX_DIMENSIONS = 3;
const MAX_TEST_MESSAGES = 50;
/** Filter, metric and dimension names may not contain ":", "*" or "$". */
const NAME_PATTERN = /^[^:*$]+$/;
const FILTER_NAME_PATTERN = /^[^:*]+$/;

export const filterName = z
  .string()
  .trim()
  .min(1, 'Enter a filter name')
  .max(MAX_FILTER_NAME_LENGTH, `Filter names can be up to ${MAX_FILTER_NAME_LENGTH} characters`)
  .regex(FILTER_NAME_PATTERN, 'Filter names cannot contain ":" or "*"');

export const filterPattern = z
  .string()
  .max(
    MAX_FILTER_PATTERN_LENGTH,
    `Filter patterns can be up to ${MAX_FILTER_PATTERN_LENGTH} characters`,
  );

function metricPart(label: string) {
  return z
    .string()
    .trim()
    .min(1, `Enter a ${label}`)
    .max(MAX_METRIC_NAME_LENGTH, `The ${label} can be up to ${MAX_METRIC_NAME_LENGTH} characters`)
    .regex(NAME_PATTERN, `The ${label} cannot contain ":", "*" or "$"`);
}

const dimensions = z
  .record(metricPart('dimension name'), z.string().trim().min(1, 'Enter a dimension value'))
  .refine((value) => Object.keys(value).length <= MAX_DIMENSIONS, {
    message: `A metric filter can have up to ${MAX_DIMENSIONS} dimensions`,
  });

const metricFilterFields = {
  filterPattern,
  metricNamespace: metricPart('metric namespace'),
  metricName: metricPart('metric name'),
  metricValue: z
    .string()
    .trim()
    .min(1, 'Enter a metric value')
    .max(
      MAX_METRIC_VALUE_LENGTH,
      `The metric value can be up to ${MAX_METRIC_VALUE_LENGTH} characters`,
    ),
  defaultValue: z.number().nullable().optional(),
  unit: z
    .enum(Object.values(StandardUnit) as [StandardUnit, ...StandardUnit[]])
    .nullable()
    .optional(),
  dimensions: dimensions.optional(),
  applyOnTransformedLogs: z.boolean().optional(),
};

function noDefaultWithDimensions(input: {
  defaultValue?: number | null;
  dimensions?: Record<string, string>;
}): boolean {
  const hasDimensions = Object.keys(input.dimensions ?? {}).length > 0;
  return !(hasDimensions && input.defaultValue !== undefined && input.defaultValue !== null);
}

const DEFAULT_WITH_DIMENSIONS = {
  path: ['defaultValue'],
  message: 'A metric filter with dimensions cannot have a default value',
};

export const createMetricFilterSchema = z
  .object({ name: filterName, ...metricFilterFields })
  .refine(noDefaultWithDimensions, DEFAULT_WITH_DIMENSIONS);

/** Read from a stored filter, which may break the rules for what a user enters. */
const loadedMetricFilter = z.object({
  filterPattern: z.string(),
  metricNamespace: z.string(),
  metricName: z.string(),
  metricValue: z.string(),
  defaultValue: metricFilterFields.defaultValue,
  unit: metricFilterFields.unit,
  dimensions: z.record(z.string(), z.string()).optional(),
});

export const updateMetricFilterSchema = z
  .object({
    ...metricFilterFields,
    // What the form was opened with: only what differs from it is saved
    loaded: loadedMetricFilter.optional(),
  })
  .refine(noDefaultWithDimensions, DEFAULT_WITH_DIMENSIONS);

export const logEventMessages = z
  .array(z.string().min(1))
  .min(1, 'Enter at least one log event message')
  .max(MAX_TEST_MESSAGES, `Test with up to ${MAX_TEST_MESSAGES} log event messages`);

export const testMetricFilterSchema = z.object({
  filterPattern: filterPattern.min(1, 'Enter a filter pattern'),
  logEventMessages,
});
