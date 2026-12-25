import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  METRIC_STREAM_FILTER_MODES,
  METRIC_STREAM_OUTPUT_FORMATS,
  type MetricStreamsService,
} from './metric-streams-service.js';

const MAX_NAME_LENGTH = 255;
/** The console's rule for stream names: letters, numbers, hyphens and underscores. */
const STREAM_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
const FIREHOSE_ARN_PATTERN = /^arn:aws[a-z-]*:firehose:[a-z0-9-]+:\d{12}:deliverystream\/.+$/;
const ROLE_ARN_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:role\/.+$/;
// IAM's own rule for role names
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
/**
 * Extended statistics a stream can add: percentiles, trimmed and winsorized statistics, percentile
 * ranks and the interquartile mean.
 */
const EXTENDED_STATISTIC_PATTERN = /^(iqm|(p|tm|tc|ts|wm|pr)\(?[\d.:%]+\)?)$/i;
const MAX_FILTERS = 1000;
const MAX_STATISTICS = 20;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;

export const metricStreamName = z
  .string()
  .min(1, 'Enter a name.')
  .max(MAX_NAME_LENGTH, `Names can be up to ${MAX_NAME_LENGTH} characters.`)
  .regex(STREAM_NAME_PATTERN, 'Names can contain only letters, numbers, hyphens and underscores.');

const namespaceText = z.string().trim().min(1).max(MAX_NAME_LENGTH);

const tagsSchema = z.record(
  z.string().min(1).max(MAX_TAG_KEY_LENGTH),
  z.string().max(MAX_TAG_VALUE_LENGTH),
);

const streamSettings = z
  .object({
    firehoseArn: z.string().regex(FIREHOSE_ARN_PATTERN, 'Enter the ARN of a Firehose stream.'),
    role: z.union([
      z.object({ roleArn: z.string().regex(ROLE_ARN_PATTERN, 'Enter the ARN of an IAM role.') }),
      z.object({
        newRoleName: z
          .string()
          .regex(
            ROLE_NAME_PATTERN,
            'Use up to 64 letters, numbers and the characters + = , . @ _ -',
          ),
      }),
    ]),
    outputFormat: z.enum(METRIC_STREAM_OUTPUT_FORMATS),
    filterMode: z.enum(METRIC_STREAM_FILTER_MODES),
    filters: z
      .array(z.object({ namespace: namespaceText, metricNames: z.array(namespaceText) }))
      .max(MAX_FILTERS),
    additionalStatistics: z
      .array(
        z.object({
          namespace: namespaceText,
          metricName: namespaceText,
          statistics: z
            .array(z.string().regex(EXTENDED_STATISTIC_PATTERN, 'Enter statistics such as p99.'))
            .min(1)
            .max(MAX_STATISTICS),
        }),
      )
      .max(MAX_FILTERS),
  })
  .refine((input) => input.filterMode === 'all' || input.filters.length > 0, {
    message: 'Choose at least one namespace.',
    path: ['filters'],
  });

const updateStreamSchema = streamSettings.and(
  // The settings that the form was opened with: the save then changes only what differs from them
  z.object({ loaded: streamSettings.optional() }),
);

const createStreamSchema = streamSettings.and(
  z.object({ name: metricStreamName, tags: tagsSchema.optional() }),
);
const stateSchema = z.object({ running: z.boolean() });
const tagsBodySchema = z.object({
  tags: tagsSchema,
  loaded: z.record(z.string(), z.string()).optional(),
});

export function createMetricStreamsRoutes(service: MetricStreamsService) {
  return new Hono()
    .get('/metric-streams', async (context) =>
      context.json({ streams: await service.listStreams() }),
    )
    .post('/metric-streams', validate('json', createStreamSchema), async (context) =>
      context.json({ stream: await service.createStream(context.req.valid('json')) }, 201),
    )
    .get('/metric-streams/:name', async (context) =>
      context.json({ stream: await service.getStream(context.req.param('name')) }),
    )
    .put('/metric-streams/:name', validate('json', updateStreamSchema), async (context) => {
      const { loaded, ...settings } = context.req.valid('json');
      return context.json({
        stream: await service.updateStream(context.req.param('name'), settings, loaded),
      });
    })
    .delete('/metric-streams/:name', async (context) => {
      await service.deleteStream(context.req.param('name'));
      return context.body(null, 204);
    })
    .put('/metric-streams/:name/state', validate('json', stateSchema), async (context) => {
      await service.setRunning(context.req.param('name'), context.req.valid('json').running);
      return context.body(null, 204);
    })
    .put('/metric-streams/:name/tags', validate('json', tagsBodySchema), async (context) => {
      await service.setTags(context.req.param('name'), context.req.valid('json'));
      return context.body(null, 204);
    });
}
