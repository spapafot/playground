import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { filterName, filterPattern } from './log-settings-schemas.js';
import type { SubscriptionFiltersService } from './subscription-filters-service.js';

const MAX_ARN_LENGTH = 2048;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
const ARN_PREFIX = String.raw`^arn:aws[\w-]*`;
const REGION_AND_ACCOUNT = String.raw`:[a-z]{2}(-[a-z]+)+-\d:\d{12}:`;
/** The shapes CloudWatch Logs takes, so a typo is refused before anything is created. */
const ARN_PATTERNS = {
  lambda: new RegExp(`${ARN_PREFIX}:lambda${REGION_AND_ACCOUNT}function:[\\w-]{1,64}(:[\\w$-]+)?$`),
  kinesis: new RegExp(`${ARN_PREFIX}:kinesis${REGION_AND_ACCOUNT}stream/[\\w.-]{1,128}$`),
  firehose: new RegExp(`${ARN_PREFIX}:firehose${REGION_AND_ACCOUNT}deliverystream/[\\w.-]{1,64}$`),
  iam: new RegExp(String.raw`^arn:aws[\w-]*:iam::\d{12}:role/[\w+=,.@/-]{1,512}$`),
};

function arnOf(kind: keyof typeof ARN_PATTERNS, label: string) {
  return z
    .string()
    .trim()
    .min(1, `Enter the ${label} ARN`)
    .max(MAX_ARN_LENGTH)
    .regex(ARN_PATTERNS[kind], `Enter the ARN of a ${label}`);
}

const roleChoice = z.union([
  z.object({ roleArn: arnOf('iam', 'IAM role') }),
  z.object({
    newRoleName: z
      .string()
      .regex(ROLE_NAME_PATTERN, 'Role names use up to 64 letters, numbers and +=,.@_-'),
  }),
]);

const destination = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('lambda'),
    functionArn: arnOf('lambda', 'Lambda function'),
  }),
  z.object({
    type: z.literal('kinesis'),
    streamArn: arnOf('kinesis', 'Kinesis data stream'),
    role: roleChoice,
  }),
  z.object({
    type: z.literal('firehose'),
    streamArn: arnOf('firehose', 'Firehose stream'),
    role: roleChoice,
  }),
]);

const subscriptionFilterSettings = {
  filterPattern,
  destination,
  distribution: z.enum(['ByLogStream', 'Random']).optional(),
  applyOnTransformedLogs: z.boolean().optional(),
};

const createSubscriptionFilterSchema = z.object({
  name: filterName,
  ...subscriptionFilterSettings,
});
const updateSubscriptionFilterSchema = z.object({
  ...subscriptionFilterSettings,
  // What the form was opened with: only what differs from it is saved
  loaded: z
    .object({
      filterPattern: z.string(),
      destinationArn: z.string(),
      roleArn: z.string().nullable(),
      distribution: z.string(),
    })
    .optional(),
});

export function createSubscriptionFilterRoutes(service: SubscriptionFiltersService) {
  return new Hono()
    .get('/log-groups/:name/subscription-filters', async (context) =>
      context.json({
        subscriptionFilters: await service.listSubscriptionFilters(context.req.param('name')),
      }),
    )
    .post(
      '/log-groups/:name/subscription-filters',
      validate('json', createSubscriptionFilterSchema),
      async (context) => {
        const subscriptionFilter = await service.createSubscriptionFilter(
          context.req.param('name'),
          context.req.valid('json'),
        );
        return context.json({ subscriptionFilter }, 201);
      },
    )
    .put(
      '/log-groups/:name/subscription-filters/:filter',
      validate('json', updateSubscriptionFilterSchema),
      async (context) => {
        const { loaded, ...edited } = context.req.valid('json');
        const subscriptionFilter = await service.updateSubscriptionFilter(
          context.req.param('name'),
          context.req.param('filter'),
          edited,
          loaded,
        );
        return context.json({ subscriptionFilter });
      },
    )
    .delete('/log-groups/:name/subscription-filters/:filter', async (context) => {
      await service.deleteSubscriptionFilter(
        context.req.param('name'),
        context.req.param('filter'),
      );
      return context.body(null, 204);
    });
}
