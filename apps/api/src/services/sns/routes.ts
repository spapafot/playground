import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import { isLambdaFunctionArn } from '../shared/lambda-permission.js';
import { DELIVERY_LOGGING_ATTRIBUTES } from './delivery-logging/delivery-logging.js';
import { createDeliveryLoggingRoutes } from './delivery-logging/routes.js';
import { createIntegrationRoutes } from './integrations/routes.js';
import { createMobilePushRoutes } from './mobile-push/routes.js';
import { createSmsRoutes } from './sms/routes.js';
import type { SnsAreaRoutes, SnsContext } from './sns-context.js';
import { topicTypeFromName, topicNameFromArn, type SnsService } from './sns-service.js';

const MAX_TOPIC_NAME_LENGTH = 256;
const MAX_SUBJECT_LENGTH = 100;
const MAX_MESSAGE_ID_LENGTH = 128;
const MAX_MESSAGE_ATTRIBUTES = 10;
const TOPIC_NAME_PATTERN = /^[A-Za-z0-9_-]+(\.fifo)?$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/;
const BASE64_BLOCK_LENGTH = 4;

const SUBSCRIPTION_PROTOCOLS = [
  'http',
  'https',
  'email',
  'email-json',
  'sms',
  'sqs',
  'application',
  'lambda',
  'firehose',
] as const;

const booleanText = z.enum(['true', 'false']);
const tagMap = z.record(z.string().min(1), z.string());
const filterPolicyScope = z.enum(['MessageAttributes', 'MessageBody']);

/** The success and failure roles and the sample rate of every protocol, all optional. */
const deliveryLoggingFields = Object.fromEntries(
  DELIVERY_LOGGING_ATTRIBUTES.map((attributeName) => [attributeName, z.string().optional()]),
);

const createTopicSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_TOPIC_NAME_LENGTH)
    .regex(TOPIC_NAME_PATTERN, 'Topic names use letters, numbers, - and _'),
  attributes: z
    .strictObject({
      FifoTopic: booleanText.optional(),
      ContentBasedDeduplication: booleanText.optional(),
      FifoThroughputScope: z.enum(['MessageGroup', 'Topic']).optional(),
      DisplayName: z.string().optional(),
      MaximumMessageSize: z.string().optional(),
      Policy: z.string().optional(),
      DeliveryPolicy: z.string().optional(),
      KmsMasterKeyId: z.string().optional(),
      TracingConfig: z.enum(['Active', 'PassThrough']).optional(),
      ArchivePolicy: z.string().optional(),
      ...deliveryLoggingFields,
    })
    .optional(),
  tags: z.record(z.string().min(1), z.string()).optional(),
});

/** Only the settings the Edit topic page can change; type and throughput are fixed. */
const updateTopicSchema = z.object({
  attributes: z.strictObject({
    DisplayName: z.string().optional(),
    MaximumMessageSize: z.string().optional(),
    Policy: z.string().optional(),
    DeliveryPolicy: z.string().optional(),
    KmsMasterKeyId: z.string().optional(),
    TracingConfig: z.enum(['Active', 'PassThrough']).optional(),
    ContentBasedDeduplication: booleanText.optional(),
    ArchivePolicy: z.string().optional(),
    ...deliveryLoggingFields,
  }),
  tags: tagMap.optional(),
  // What the page was opened with: a save must not undo a change made elsewhere since
  loaded: z
    .object({
      policy: z.string().nullable(),
      deliveryPolicy: z.string().nullable(),
      tags: tagMap,
    })
    .partial()
    .optional(),
});

const topicTagsSchema = z.object({ tags: tagMap, loaded: tagMap.optional() });

function isJsonArray(text: string): boolean {
  try {
    return Array.isArray(JSON.parse(text));
  } catch {
    return false;
  }
}

function isBase64(text: string): boolean {
  return text.length % BASE64_BLOCK_LENGTH === 0 && BASE64_PATTERN.test(text);
}

function hasDefaultEntry(message: string): boolean {
  try {
    const parsed: unknown = JSON.parse(message);
    return typeof parsed === 'object' && parsed !== null && 'default' in parsed;
  } catch {
    return false;
  }
}

const publishAttributeSchema = z
  .object({
    name: z.string().min(1),
    type: z.enum(['String', 'String.Array', 'Number', 'Binary']),
    value: z.string().min(1),
  })
  .superRefine((attribute, context) => {
    const isValid =
      attribute.type === 'String' ||
      (attribute.type === 'Number' && Number.isFinite(Number(attribute.value))) ||
      (attribute.type === 'String.Array' && isJsonArray(attribute.value)) ||
      (attribute.type === 'Binary' && isBase64(attribute.value));
    if (!isValid) {
      context.addIssue({
        code: 'custom',
        path: ['value'],
        message: `Not a valid ${attribute.type} value`,
      });
    }
  });

const publishSchema = z
  .object({
    subject: z.string().max(MAX_SUBJECT_LENGTH).optional(),
    message: z.string().min(1),
    messageStructure: z.literal('json').optional(),
    messageGroupId: z.string().max(MAX_MESSAGE_ID_LENGTH).optional(),
    messageDeduplicationId: z.string().max(MAX_MESSAGE_ID_LENGTH).optional(),
    attributes: z.array(publishAttributeSchema).max(MAX_MESSAGE_ATTRIBUTES).optional(),
  })
  .superRefine((input, context) => {
    if (input.messageStructure === 'json' && !hasDefaultEntry(input.message)) {
      context.addIssue({
        code: 'custom',
        path: ['message'],
        message: 'A custom payload must be a JSON object with a "default" key',
      });
    }
  });

const subscriptionAttributesSchema = z.strictObject({
  FilterPolicy: z.string().optional(),
  FilterPolicyScope: filterPolicyScope.optional(),
  RawMessageDelivery: booleanText.optional(),
  RedrivePolicy: z.string().optional(),
  DeliveryPolicy: z.string().optional(),
  SubscriptionRoleArn: z.string().optional(),
  ReplayPolicy: z.string().optional(),
});

const createSubscriptionSchema = z
  .object({
    topicArn: z.string().startsWith('arn:', 'Enter a topic ARN'),
    protocol: z.enum(SUBSCRIPTION_PROTOCOLS),
    endpoint: z.string().min(1),
    attributes: subscriptionAttributesSchema.optional(),
    allowQueueAccess: z.boolean().optional(),
    allowFunctionInvoke: z.boolean().optional(),
  })
  .superRefine((input, context) => {
    // The invoke permission is added before Subscribe, so a bad endpoint must stop both
    if (input.protocol === 'lambda' && !isLambdaFunctionArn(input.endpoint)) {
      context.addIssue({
        code: 'custom',
        path: ['endpoint'],
        message: 'Enter a Lambda function ARN',
      });
    }
  });

const confirmSubscriptionSchema = z.object({ token: z.string().min(1) });

const updateSubscriptionSchema = z.object({
  attributes: subscriptionAttributesSchema,
  loaded: z.object({ filterPolicy: z.string().nullable() }).partial().optional(),
});

function validationError(message: string) {
  return { error: { code: 'VALIDATION_ERROR', message } };
}

const AREA_ROUTES: SnsAreaRoutes[] = [
  createDeliveryLoggingRoutes,
  createIntegrationRoutes,
  createMobilePushRoutes,
  createSmsRoutes,
];

export function createSnsRoutes(service: SnsService, snsContext: SnsContext) {
  const routes = createTopicAndSubscriptionRoutes(service);
  for (const createAreaRoutes of AREA_ROUTES) routes.route('/', createAreaRoutes(snsContext));
  return routes;
}

function createTopicAndSubscriptionRoutes(service: SnsService) {
  return new Hono()
    .get('/topics', async (context) => context.json({ topics: await service.listTopics() }))
    .post('/topics', validate('json', createTopicSchema), async (context) => {
      const input = context.req.valid('json');
      const arn = await service.createTopic(input);
      return context.json({ arn }, 201);
    })
    .get('/topics/:arn', async (context) =>
      context.json({ topic: await service.getTopic(context.req.param('arn')) }),
    )
    .patch('/topics/:arn', validate('json', updateTopicSchema), async (context) => {
      const topicArn = context.req.param('arn');
      const { attributes, ...input } = context.req.valid('json');
      const isStandard = topicTypeFromName(topicNameFromArn(topicArn)) === 'Standard';
      if (isStandard && attributes.ContentBasedDeduplication !== undefined) {
        return context.json(
          validationError('attributes.ContentBasedDeduplication: only FIFO topics have it'),
          400,
        );
      }
      await service.updateTopic(topicArn, {
        ...input,
        attributes: attributes as Record<string, string>,
      });
      return context.body(null, 204);
    })
    .put('/topics/:arn/tags', validate('json', topicTagsSchema), async (context) => {
      const { tags, loaded } = context.req.valid('json');
      await service.setTopicTags(context.req.param('arn'), tags, loaded);
      return context.body(null, 204);
    })
    .delete('/topics/:arn', async (context) => {
      await service.deleteTopic(context.req.param('arn'));
      return context.body(null, 204);
    })
    .get('/topics/:arn/subscriptions', async (context) =>
      context.json({
        subscriptions: await service.listTopicSubscriptions(context.req.param('arn')),
      }),
    )
    .post(
      '/topics/:arn/confirm-subscription',
      validate('json', confirmSubscriptionSchema),
      async (context) => {
        const arn = await service.confirmSubscription(
          context.req.param('arn'),
          context.req.valid('json').token,
        );
        return context.json({ arn });
      },
    )
    .post('/topics/:arn/publish', validate('json', publishSchema), async (context) => {
      const published = await service.publish(context.req.param('arn'), context.req.valid('json'));
      return context.json(published, 201);
    })
    .get('/subscriptions', async (context) =>
      context.json({ subscriptions: await service.listSubscriptions() }),
    )
    .post('/subscriptions', validate('json', createSubscriptionSchema), async (context) => {
      const arn = await service.createSubscription(context.req.valid('json'));
      return context.json({ arn }, 201);
    })
    .get('/subscriptions/:arn', async (context) =>
      context.json({ subscription: await service.getSubscription(context.req.param('arn')) }),
    )
    .patch('/subscriptions/:arn', validate('json', updateSubscriptionSchema), async (context) => {
      const { attributes, loaded } = context.req.valid('json');
      await service.updateSubscription(context.req.param('arn'), {
        attributes: attributes as Record<string, string>,
        loaded,
      });
      return context.body(null, 204);
    })
    .delete('/subscriptions/:arn', async (context) => {
      await service.deleteSubscription(context.req.param('arn'));
      return context.body(null, 204);
    });
}
