import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { RdsAreaRoutes } from '../rds-context.js';
import {
  getDbLoad,
  getTopDimensions,
  INSIGHTS_PERIODS,
  TOP_DIMENSION_GROUPS,
} from './insights-service.js';
import {
  createIntegration,
  deleteIntegration,
  getIntegration,
  listIntegrations,
  modifyIntegration,
} from './integrations-service.js';
import {
  CLIENT_PASSWORD_AUTH_TYPES,
  createProxy,
  deleteProxy,
  getProxy,
  IAM_AUTH_MODES,
  listProxies,
  listServiceRoles,
  listTargetGroups,
  listTargets,
  modifyProxy,
  PROXY_ENGINE_FAMILIES,
} from './proxies-service.js';
import {
  createProxyEndpoint,
  deleteProxyEndpoint,
  getProxyEndpoint,
  listProxyEndpoints,
  modifyProxyEndpoint,
  PROXY_ENDPOINT_ROLES,
} from './proxy-endpoints-service.js';
import { createQueryEditorCredentials, runStatement } from './query-editor-service.js';
import { listSecrets } from './secrets-service.js';

// RDS identifiers: a letter first, then letters, digits and single hyphens, no trailing hyphen
const IDENTIFIER_PATTERN = /^[A-Za-z](?:-?[A-Za-z0-9])*$/;
const PROXY_NAME_MAX = 60;
const PROXY_ENDPOINT_NAME_MAX = 63;
const INTEGRATION_NAME_MAX = 63;
const INTEGRATION_DESCRIPTION_MAX = 1000;
const INTEGRATION_TARGET_MIN = 20;
const DATA_FILTER_MAX = 25600;
// IAM's role name rule
const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
// Secrets Manager allows these in a secret name; the username becomes part of one
const SECRET_NAME_PART_PATTERN = /^[\w+=.@-]+$/;
const USERNAME_MAX = 128;
const PASSWORD_MAX = 4096;
const DATABASE_NAME_MAX = 64;
// The Data API's limit on the sql parameter
const SQL_MAX_LENGTH = 65536;
const MIN_IDLE_TIMEOUT_SECONDS = 1;
const MAX_IDLE_TIMEOUT_SECONDS = 28_800;
const MAX_BORROW_TIMEOUT_SECONDS = 300;
const MAX_PERCENT = 100;
const MIN_PROXY_SUBNETS = 2;
const MAX_TAGS = 50;
const INIT_QUERY_MAX = 2000;
// KMS takes 8, and RDS adds 2 of its own
const MAX_ENCRYPTION_CONTEXT_PAIRS = 6;

const arnField = z.string().startsWith('arn:');
const identifier = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .regex(IDENTIFIER_PATTERN, 'Use letters, digits and single hyphens, starting with a letter');

const tagsField = z
  .array(z.object({ key: z.string().min(1).max(128), value: z.string().max(256) }))
  .max(MAX_TAGS);

const runStatementSchema = z.object({
  clusterArn: arnField,
  secretArn: arnField,
  database: z.string().max(DATABASE_NAME_MAX).optional(),
  sql: z.string().trim().min(1).max(SQL_MAX_LENGTH),
});

const createCredentialsSchema = z.object({
  clusterId: identifier(INTEGRATION_NAME_MAX),
  username: z.string().min(1).max(USERNAME_MAX).regex(SECRET_NAME_PART_PATTERN),
  password: z.string().min(1).max(PASSWORD_MAX),
});

const authFields = {
  secretArns: z.array(arnField).min(1),
  clientPasswordAuthType: z.enum(CLIENT_PASSWORD_AUTH_TYPES),
  iamAuth: z.enum(IAM_AUTH_MODES),
};

const connectionPoolSchema = z
  .object({
    maxConnectionsPercent: z.number().int().min(1).max(MAX_PERCENT).optional(),
    maxIdleConnectionsPercent: z.number().int().min(0).max(MAX_PERCENT).optional(),
    connectionBorrowTimeout: z.number().int().min(0).max(MAX_BORROW_TIMEOUT_SECONDS).optional(),
    initQuery: z.string().max(INIT_QUERY_MAX).optional(),
  })
  .refine(
    (pool) =>
      pool.maxIdleConnectionsPercent === undefined ||
      pool.maxIdleConnectionsPercent <= (pool.maxConnectionsPercent ?? MAX_PERCENT),
    { message: 'Maximum idle connections cannot be above the maximum connections.' },
  );

const idleTimeoutField = z
  .number()
  .int()
  .min(MIN_IDLE_TIMEOUT_SECONDS)
  .max(MAX_IDLE_TIMEOUT_SECONDS);

const subnetIdField = z.string().startsWith('subnet-');
const securityGroupIdsField = z.array(z.string().startsWith('sg-'));
// Only a new proxy or endpoint gets the default group of its VPC when none is chosen
const changedGroupIdsField = securityGroupIdsField.min(1, 'Choose at least one security group.');

const createProxySchema = z.object({
  name: identifier(PROXY_NAME_MAX),
  engineFamily: z.enum(PROXY_ENGINE_FAMILIES),
  idleClientTimeout: idleTimeoutField,
  requireTls: z.boolean(),
  debugLogging: z.boolean(),
  role: z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('new'), roleName: z.string().regex(ROLE_NAME_PATTERN) }),
    z.object({ mode: z.literal('existing'), roleArn: arnField }),
  ]),
  ...authFields,
  subnetIds: z.array(subnetIdField).min(MIN_PROXY_SUBNETS),
  securityGroupIds: securityGroupIdsField,
  target: z.object({ kind: z.enum(['instance', 'cluster']), id: identifier(INTEGRATION_NAME_MAX) }),
  connectionPool: connectionPoolSchema,
  tags: tagsField,
});

const modifyProxySchema = z.object({
  newName: identifier(PROXY_NAME_MAX).optional(),
  idleClientTimeout: idleTimeoutField.optional(),
  requireTls: z.boolean().optional(),
  debugLogging: z.boolean().optional(),
  roleArn: arnField.optional(),
  securityGroupIds: changedGroupIdsField.optional(),
  auth: z.object(authFields).partial().optional(),
  connectionPool: connectionPoolSchema.optional(),
  loaded: z
    .object({
      secretArns: z.array(z.string()).optional(),
      securityGroupIds: z.array(z.string()).optional(),
      poolShares: z
        .object({
          maxConnectionsPercent: z.number().nullable(),
          maxIdleConnectionsPercent: z.number().nullable(),
        })
        .optional(),
    })
    .optional(),
});

const createProxyEndpointSchema = z.object({
  name: identifier(PROXY_ENDPOINT_NAME_MAX),
  targetRole: z.enum(PROXY_ENDPOINT_ROLES),
  subnetIds: z.array(subnetIdField).min(1),
  securityGroupIds: securityGroupIdsField,
});

const modifyProxyEndpointSchema = z.object({
  newName: identifier(PROXY_ENDPOINT_NAME_MAX).optional(),
  securityGroupIds: changedGroupIdsField.optional(),
  loaded: z.object({ securityGroupIds: z.array(z.string()) }).optional(),
});

const insightsParamSchema = z.object({ resourceId: z.string().regex(/^db-[A-Za-z0-9]+$/) });

const windowSchema = z
  .object({
    startTime: z.iso.datetime({ offset: true }).transform((text) => new Date(text)),
    endTime: z.iso.datetime({ offset: true }).transform((text) => new Date(text)),
  })
  .refine((window) => window.startTime < window.endTime, {
    message: 'startTime must be before endTime.',
  });

const dbLoadQuerySchema = windowSchema.and(
  z.object({
    periodSeconds: z.coerce
      .number()
      .refine((period) => (INSIGHTS_PERIODS as readonly number[]).includes(period), {
        message: `periodSeconds must be one of ${INSIGHTS_PERIODS.join(', ')}.`,
      }),
  }),
);

const topQuerySchema = windowSchema.and(z.object({ group: z.enum(TOP_DIMENSION_GROUPS) }));

const encryptionContextField = z
  .record(z.string().min(1), z.string())
  .refine((context) => Object.keys(context).length <= MAX_ENCRYPTION_CONTEXT_PAIRS, {
    message: `Use up to ${MAX_ENCRYPTION_CONTEXT_PAIRS} encryption context pairs.`,
  });

const createIntegrationSchema = z
  .object({
    name: identifier(INTEGRATION_NAME_MAX),
    description: z.string().max(INTEGRATION_DESCRIPTION_MAX).optional(),
    sourceArn: arnField,
    targetArn: arnField.min(INTEGRATION_TARGET_MIN),
    dataFilter: z.string().max(DATA_FILTER_MAX).optional(),
    kmsKeyId: z.string().min(1).optional(),
    encryptionContext: encryptionContextField.optional(),
    tags: tagsField,
  })
  .refine(({ kmsKeyId, encryptionContext }) => !encryptionContext || kmsKeyId !== undefined, {
    message: 'An encryption context needs an AWS KMS key.',
  });

const modifyIntegrationSchema = z.object({
  newName: identifier(INTEGRATION_NAME_MAX).optional(),
  description: z.string().max(INTEGRATION_DESCRIPTION_MAX).optional(),
  dataFilter: z.string().max(DATA_FILTER_MAX).optional(),
  loaded: z.object({ dataFilter: z.string().nullable() }).optional(),
});

/**
 * The connections area: the query editor (Data API), RDS Proxy, Database Insights (Performance
 * Insights) and zero-ETL integrations. Static segments come before the ":name" routes.
 */
export const createConnectionsRoutes: RdsAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/query-editor/secrets', async (c) => c.json({ secrets: await listSecrets(context) }));

  routes.post('/query-editor/credentials', validate('json', createCredentialsSchema), async (c) =>
    c.json({ secret: await createQueryEditorCredentials(context, c.req.valid('json')) }, 201),
  );

  routes.post('/query-editor/statements', validate('json', runStatementSchema), async (c) =>
    c.json({ result: await runStatement(context, c.req.valid('json')) }),
  );

  routes.get('/proxies', async (c) => c.json({ proxies: await listProxies(context) }));

  routes.get('/proxies/options/secrets', async (c) =>
    c.json({ secrets: await listSecrets(context) }),
  );

  routes.get('/proxies/options/service-roles', async (c) =>
    c.json({ roles: await listServiceRoles(context) }),
  );

  routes.post('/proxies', validate('json', createProxySchema), async (c) =>
    c.json({ proxy: await createProxy(context, c.req.valid('json')) }, 201),
  );

  routes.get('/proxies/:name', async (c) =>
    c.json({ proxy: await getProxy(context, c.req.param('name')) }),
  );

  routes.patch('/proxies/:name', validate('json', modifyProxySchema), async (c) =>
    c.json({ proxy: await modifyProxy(context, c.req.param('name'), c.req.valid('json')) }),
  );

  routes.delete('/proxies/:name', async (c) => {
    await deleteProxy(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.get('/proxies/:name/target-groups', async (c) =>
    c.json({ targetGroups: await listTargetGroups(context, c.req.param('name')) }),
  );

  routes.get('/proxies/:name/targets', async (c) =>
    c.json({ targets: await listTargets(context, c.req.param('name')) }),
  );

  routes.get('/proxies/:name/endpoints', async (c) =>
    c.json({ endpoints: await listProxyEndpoints(context, c.req.param('name')) }),
  );

  routes.post(
    '/proxies/:name/endpoints',
    validate('json', createProxyEndpointSchema),
    async (c) => {
      const endpoint = await createProxyEndpoint(context, c.req.param('name'), c.req.valid('json'));
      return c.json({ endpoint }, 201);
    },
  );

  routes.get('/proxies/:name/endpoints/:endpointName', async (c) => {
    const { name, endpointName } = c.req.param();
    return c.json({ endpoint: await getProxyEndpoint(context, name, endpointName) });
  });

  routes.patch(
    '/proxies/:name/endpoints/:endpointName',
    validate('json', modifyProxyEndpointSchema),
    async (c) => {
      const { name, endpointName } = c.req.param();
      const input = c.req.valid('json');
      return c.json({ endpoint: await modifyProxyEndpoint(context, name, endpointName, input) });
    },
  );

  routes.delete('/proxies/:name/endpoints/:endpointName', async (c) => {
    await deleteProxyEndpoint(context, c.req.param('endpointName'));
    return c.body(null, 204);
  });

  routes.get(
    '/insights/:resourceId/db-load',
    validate('param', insightsParamSchema),
    validate('query', dbLoadQuerySchema),
    async (c) =>
      c.json({
        series: await getDbLoad(context, c.req.valid('param').resourceId, c.req.valid('query')),
      }),
  );

  routes.get(
    '/insights/:resourceId/top',
    validate('param', insightsParamSchema),
    validate('query', topQuerySchema),
    async (c) => {
      const { group, ...window } = c.req.valid('query');
      return c.json({
        keys: await getTopDimensions(context, c.req.valid('param').resourceId, group, window),
      });
    },
  );

  routes.get('/integrations', async (c) =>
    c.json({ integrations: await listIntegrations(context) }),
  );

  routes.post('/integrations', validate('json', createIntegrationSchema), async (c) =>
    c.json({ integration: await createIntegration(context, c.req.valid('json')) }, 201),
  );

  routes.get('/integrations/:name', async (c) =>
    c.json({ integration: await getIntegration(context, c.req.param('name')) }),
  );

  routes.patch('/integrations/:name', validate('json', modifyIntegrationSchema), async (c) =>
    c.json({
      integration: await modifyIntegration(context, c.req.param('name'), c.req.valid('json')),
    }),
  );

  routes.delete('/integrations/:name', async (c) => {
    await deleteIntegration(context, c.req.param('name'));
    return c.body(null, 204);
  });

  return routes;
};
