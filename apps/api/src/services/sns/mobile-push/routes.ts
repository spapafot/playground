import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { SnsAreaRoutes } from '../sns-context.js';
import {
  createPlatformApplication,
  createPlatformEndpoint,
  deletePlatformApplication,
  deletePlatformEndpoint,
  getPlatformApplication,
  listPlatformApplications,
  listPlatformEndpoints,
  PLATFORMS,
  updatePlatformApplication,
  updatePlatformEndpoint,
} from './mobile-push-service.js';

const MAX_APPLICATION_NAME_LENGTH = 256;
const MAX_USER_DATA_LENGTH = 2048;

const credentialFields = {
  credential: z.string().min(1),
  principal: z.string().min(1).optional(),
  appleTeamId: z.string().min(1).optional(),
  appleBundleId: z.string().min(1).optional(),
};

const createApplicationSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_APPLICATION_NAME_LENGTH)
    .regex(/^[\w.-]+$/, 'Application names use letters, numbers, ., - and _'),
  platform: z.enum(PLATFORMS),
  ...credentialFields,
});

const eventTopic = z.string().startsWith('arn:', 'Enter a topic ARN').nullable();

const updateApplicationSchema = z
  .object({
    credentials: z.object(credentialFields).optional(),
    eventTopics: z
      .object({
        endpointCreated: eventTopic,
        endpointUpdated: eventTopic,
        endpointDeleted: eventTopic,
      })
      .partial()
      .optional(),
  })
  .refine((input) => input.credentials || input.eventTopics, 'Send credentials or eventTopics');

const createEndpointSchema = z.object({
  token: z.string().min(1),
  userData: z.string().max(MAX_USER_DATA_LENGTH).optional(),
});

const updateEndpointSchema = z
  .object({
    token: z.string().min(1).optional(),
    enabled: z.boolean().optional(),
    userData: z.string().max(MAX_USER_DATA_LENGTH).optional(),
  })
  .refine((input) => Object.keys(input).length > 0, 'Send at least one attribute');

export const createMobilePushRoutes: SnsAreaRoutes = (sns) =>
  new Hono()
    .get('/platform-applications', async (context) =>
      context.json({ platformApplications: await listPlatformApplications(sns.sns()) }),
    )
    .post('/platform-applications', validate('json', createApplicationSchema), async (context) => {
      const arn = await createPlatformApplication(sns.sns(), context.req.valid('json'));
      return context.json({ arn }, 201);
    })
    .get('/platform-applications/:arn', async (context) =>
      context.json({
        platformApplication: await getPlatformApplication(sns.sns(), context.req.param('arn')),
      }),
    )
    .patch(
      '/platform-applications/:arn',
      validate('json', updateApplicationSchema),
      async (context) => {
        await updatePlatformApplication(
          sns.sns(),
          context.req.param('arn'),
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .delete('/platform-applications/:arn', async (context) => {
      const arn = context.req.param('arn');
      // DeletePlatformApplication succeeds for an unknown ARN; this lookup answers 404 instead
      await getPlatformApplication(sns.sns(), arn);
      await deletePlatformApplication(sns.sns(), arn);
      return context.body(null, 204);
    })
    .get('/platform-applications/:arn/endpoints', async (context) =>
      context.json({
        endpoints: await listPlatformEndpoints(sns.sns(), context.req.param('arn')),
      }),
    )
    .post(
      '/platform-applications/:arn/endpoints',
      validate('json', createEndpointSchema),
      async (context) => {
        const arn = await createPlatformEndpoint(
          sns.sns(),
          context.req.param('arn'),
          context.req.valid('json'),
        );
        return context.json({ arn }, 201);
      },
    )
    .patch('/platform-endpoints/:arn', validate('json', updateEndpointSchema), async (context) => {
      await updatePlatformEndpoint(sns.sns(), context.req.param('arn'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .delete('/platform-endpoints/:arn', async (context) => {
      await deletePlatformEndpoint(sns.sns(), context.req.param('arn'));
      return context.body(null, 204);
    });
