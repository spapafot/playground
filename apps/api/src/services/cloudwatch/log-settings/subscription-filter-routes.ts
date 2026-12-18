import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { filterName, filterPattern } from './log-settings-schemas.js';
import type { SubscriptionFiltersService } from './subscription-filters-service.js';

const MAX_ARN_LENGTH = 2048;
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;

function arnOf(service: string, label: string) {
  return z
    .string()
    .trim()
    .min(1, `Enter the ${label} ARN`)
    .max(MAX_ARN_LENGTH)
    .refine((arn) => arn.startsWith('arn:') && arn.split(':')[2] === service, {
      message: `Enter the ARN of a ${label}`,
    });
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

const createSubscriptionFilterSchema = z.object({
  name: filterName,
  filterPattern,
  destination,
  distribution: z.enum(['ByLogStream', 'Random']).optional(),
  applyOnTransformedLogs: z.boolean().optional(),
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
    .delete('/log-groups/:name/subscription-filters/:filter', async (context) => {
      await service.deleteSubscriptionFilter(
        context.req.param('name'),
        context.req.param('filter'),
      );
      return context.body(null, 204);
    });
}
