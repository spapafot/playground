import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { RdsAreaRoutes } from '../rds-context.js';
import {
  listCertificates,
  removeDefaultCertificateOverride,
  rotateInstanceCertificate,
  setDefaultCertificate,
} from './certificates-service.js';
import { getDashboard } from './dashboard-service.js';
import {
  createEventSubscription,
  deleteEventSubscription,
  getEventSubscription,
  listEventSubscriptions,
  listSnsTopics,
  listSourceTypes,
  modifyEventSubscription,
} from './event-subscriptions-service.js';
import { listRecentEvents } from './events-service.js';
import { listRecommendations } from './recommendations-service.js';
import {
  listSubscriptionSources,
  SOURCE_IDENTIFIER_PATTERN,
  SUBSCRIPTION_SOURCE_TYPES,
} from './sources-service.js';

// "The name must be less than 255 characters."
const MAX_SUBSCRIPTION_NAME_LENGTH = 254;
const MAX_IDENTIFIER_LENGTH = 255;
const MAX_SOURCE_IDS = 100;
const MAX_EVENT_CATEGORIES = 30;
const MAX_CATEGORY_LENGTH = 100;
const MAX_ARN_LENGTH = 2048;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

// Playground's rule; the emulator also accepts other characters, which the paths would carry
const SUBSCRIPTION_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;

const sourceType = z.enum(SUBSCRIPTION_SOURCE_TYPES);

const subscriptionSchema = z.object({
  snsTopicArn: z.string().startsWith('arn:').max(MAX_ARN_LENGTH),
  sourceType,
  sourceIds: z
    .array(
      z
        .string()
        .max(MAX_IDENTIFIER_LENGTH)
        .regex(SOURCE_IDENTIFIER_PATTERN, 'Not a valid source identifier'),
    )
    .max(MAX_SOURCE_IDS),
  eventCategories: z.array(z.string().min(1).max(MAX_CATEGORY_LENGTH)).max(MAX_EVENT_CATEGORIES),
  enabled: z.boolean(),
});

const modifySubscriptionSchema = subscriptionSchema.partial().extend({
  loaded: z
    .object({
      sourceType: z.string().nullable(),
      sourceIds: z.array(z.string()),
      eventCategories: z.array(z.string()),
    })
    .optional(),
});

const createSubscriptionSchema = subscriptionSchema.extend({
  name: z
    .string()
    .min(1)
    .max(MAX_SUBSCRIPTION_NAME_LENGTH)
    .regex(SUBSCRIPTION_NAME_PATTERN, 'Use letters, digits, hyphens and underscores'),
});

const sourcesQuerySchema = z.object({ sourceType });

const defaultCertificateSchema = z.object({ certificateId: z.string().min(1) });

const rotateCertificateSchema = z.object({
  certificateId: z.string().min(1),
  applyImmediately: z.boolean(),
});

/** The operations area's routes; see routes.ts in the module root for this area's path prefixes. */
export const createOperationsRoutes: RdsAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/dashboard', async (c) => c.json({ dashboard: await getDashboard(context) }));

  routes.get('/events', async (c) => c.json({ events: await listRecentEvents(context) }));

  routes.get('/event-subscriptions', async (c) =>
    c.json({ subscriptions: await listEventSubscriptions(context) }),
  );

  routes.post('/event-subscriptions', validate('json', createSubscriptionSchema), async (c) =>
    c.json(
      { subscription: await createEventSubscription(context, c.req.valid('json')) },
      HTTP_CREATED,
    ),
  );

  // Two segments under the prefix, so no subscription name can shadow them
  routes.get('/event-subscriptions/options/sns-topics', async (c) =>
    c.json({ topics: await listSnsTopics(context) }),
  );

  routes.get('/event-subscriptions/options/source-types', async (c) =>
    c.json({ sourceTypes: await listSourceTypes(context) }),
  );

  routes.get(
    '/event-subscriptions/options/sources',
    validate('query', sourcesQuerySchema),
    async (c) =>
      c.json({
        sources: await listSubscriptionSources(context, c.req.valid('query').sourceType),
      }),
  );

  routes.get('/event-subscriptions/:name', async (c) =>
    c.json({ subscription: await getEventSubscription(context, c.req.param('name')) }),
  );

  routes.patch(
    '/event-subscriptions/:name',
    validate('json', modifySubscriptionSchema),
    async (c) =>
      c.json({
        subscription: await modifyEventSubscription(
          context,
          c.req.param('name'),
          c.req.valid('json'),
        ),
      }),
  );

  routes.delete('/event-subscriptions/:name', async (c) => {
    await deleteEventSubscription(context, c.req.param('name'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/recommendations', async (c) =>
    c.json({ recommendations: await listRecommendations(context) }),
  );

  routes.get('/certificates', async (c) =>
    c.json({ certificates: await listCertificates(context) }),
  );

  routes.put('/certificates/default', validate('json', defaultCertificateSchema), async (c) => {
    await setDefaultCertificate(context, c.req.valid('json').certificateId);
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.delete('/certificates/default', async (c) => {
    await removeDefaultCertificateOverride(context);
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.post(
    '/certificates/db-instances/:id',
    validate('json', rotateCertificateSchema),
    async (c) => {
      const { certificateId, applyImmediately } = c.req.valid('json');
      await rotateInstanceCertificate(context, c.req.param('id'), certificateId, applyImmediately);
      return c.body(null, HTTP_NO_CONTENT);
    },
  );

  return routes;
};
