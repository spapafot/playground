import type { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import { loadedSchema } from '../cloudfront-schemas.js';
import { createPoliciesService, type PolicyService } from './policies-service.js';
import type { PolicyBase } from './policy-kind.js';

const CREATED = 201;
const NO_CONTENT = 204;

// CloudFront checks the lengths, the numbers and the values. A stored one that breaks a rule of
// today must not block a change of another setting.
const names = z.array(z.string().min(1));
const seconds = z.int().min(0);
const nameChoice = z.object({ behavior: z.string().min(1), names });
const baseFields = { name: z.string().min(1), description: z.string() };
const overridesOrigin = z.boolean();

const cachePolicyFields = {
  ...baseFields,
  minTtl: seconds,
  defaultTtl: seconds,
  maxTtl: seconds,
  headers: nameChoice,
  queryStrings: nameChoice,
  cookies: nameChoice,
  supportsGzip: z.boolean(),
  supportsBrotli: z.boolean(),
};

const originRequestPolicyFields = {
  ...baseFields,
  headers: nameChoice,
  queryStrings: nameChoice,
  cookies: nameChoice,
};

const responseHeadersPolicyFields = {
  ...baseFields,
  cors: z
    .object({
      allowedOrigins: names,
      allowedHeaders: names,
      allowedMethods: names,
      exposedHeaders: names,
      maxAge: z.int().nullable(),
      allowsCredentials: z.boolean(),
      overridesOrigin,
    })
    .nullable(),
  strictTransportSecurity: z
    .object({
      maxAge: z.int(),
      includesSubdomains: z.boolean(),
      isPreloaded: z.boolean(),
      overridesOrigin,
    })
    .nullable(),
  contentTypeOptions: z.object({ overridesOrigin }).nullable(),
  frameOptions: z.object({ option: z.string(), overridesOrigin }).nullable(),
  xssProtection: z
    .object({
      isEnabled: z.boolean(),
      blocks: z.boolean(),
      reportUri: z.string().nullable(),
      overridesOrigin,
    })
    .nullable(),
  referrerPolicy: z.object({ policy: z.string(), overridesOrigin }).nullable(),
  contentSecurityPolicy: z.object({ policy: z.string(), overridesOrigin }).nullable(),
  customHeaders: z.array(z.object({ name: z.string().min(1), value: z.string(), overridesOrigin })),
  removedHeaders: names,
  serverTiming: z.object({ isEnabled: z.boolean(), samplingRate: z.number().nullable() }),
};

function routesFor<Settings extends PolicyBase, Fields extends z.ZodRawShape>(
  service: PolicyService<Settings>,
  fields: Fields,
  keys: { one: string; many: string },
) {
  const settingsSchema = z.object(fields) as unknown as z.ZodType<Settings>;
  const editSchema = editBody(fields, loadedSchema(fields)) as unknown as z.ZodType<
    Settings & { loaded?: Settings }
  >;
  return new Hono()
    .get('/', async (c) => c.json({ [keys.many]: await service.listPolicies() }))
    .post('/', validate('json', settingsSchema), async (c) =>
      c.json({ [keys.one]: await service.createPolicy(c.req.valid('json') as Settings) }, CREATED),
    )
    .get('/:id', async (c) => c.json({ [keys.one]: await service.getPolicy(c.req.param('id')) }))
    .put('/:id', validate('json', editSchema), async (c) => {
      const edit = c.req.valid('json') as Settings & { loaded?: Settings };
      await service.updatePolicy(c.req.param('id'), edit);
      return c.body(null, NO_CONTENT);
    })
    .delete('/:id', async (c) => {
      await service.deletePolicy(c.req.param('id'));
      return c.body(null, NO_CONTENT);
    });
}

export function createPolicyRoutes(getClient: () => CloudFrontClient) {
  const policies = createPoliciesService(getClient);
  return new Hono()
    .get('/policy-options', async (c) => c.json(await policies.listPolicyOptions()))
    .route(
      '/cache-policies',
      routesFor(policies.cache, cachePolicyFields, {
        one: 'cachePolicy',
        many: 'cachePolicies',
      }),
    )
    .route(
      '/origin-request-policies',
      routesFor(policies.originRequest, originRequestPolicyFields, {
        one: 'originRequestPolicy',
        many: 'originRequestPolicies',
      }),
    )
    .route(
      '/response-headers-policies',
      routesFor(policies.responseHeaders, responseHeadersPolicyFields, {
        one: 'responseHeadersPolicy',
        many: 'responseHeadersPolicies',
      }),
    );
}
