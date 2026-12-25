import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { roleChoiceSchema } from '../execution-role/new-role.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  createNetworkConnector,
  deleteNetworkConnector,
  getNetworkConnector,
  listNetworkConnectors,
  updateNetworkConnector,
} from './network-connectors-service.js';

const NAME_PATTERN = /^[a-zA-Z0-9-_]{1,64}$/;
const MAX_SUBNETS = 16;
const MAX_SECURITY_GROUPS = 5;

const settingsSchema = z.object({
  subnetIds: z.array(z.string().startsWith('subnet-')).min(1).max(MAX_SUBNETS),
  securityGroupIds: z.array(z.string().startsWith('sg-')).min(1).max(MAX_SECURITY_GROUPS),
  networkProtocol: z.enum(['IPv4', 'DualStack']).nullable().default(null),
  computeResourceType: z.enum(['MicroVm', 'WebFunction']).nullable().default(null),
});
const loadedSettingsSchema = z.object({
  subnetIds: z.array(z.string()),
  securityGroupIds: z.array(z.string()),
  networkProtocol: z.string().nullable(),
  computeResourceType: z.string().nullable(),
});
/** What is left out stays as it is. */
const updateSchema = z.object({
  subnetIds: settingsSchema.shape.subnetIds.optional(),
  securityGroupIds: settingsSchema.shape.securityGroupIds.optional(),
  networkProtocol: z.enum(['IPv4', 'DualStack']).nullable().optional(),
  computeResourceType: z.enum(['MicroVm', 'WebFunction']).nullable().optional(),
  /** The settings that the page was opened with. */
  loaded: loadedSettingsSchema.optional(),
});
const listSchema = z.object({
  /** Only the connectors that serve this compute resource type, alone or with the other. */
  serves: z.enum(['MicroVm', 'WebFunction']).optional(),
});
const createSchema = settingsSchema.extend({
  name: z.string().regex(NAME_PATTERN, 'Names use letters, numbers, hyphens and underscores'),
  operatorRole: roleChoiceSchema,
});

/** VPC egress network connectors for MicroVMs and Web Functions (/network-connectors). */
export function createNetworkConnectorsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/network-connectors', validate('query', listSchema), async (c) =>
    c.json({
      networkConnectors: await listNetworkConnectors(context, c.req.valid('query').serves),
    }),
  );

  routes.post('/network-connectors', validate('json', createSchema), async (c) =>
    c.json({ networkConnector: await createNetworkConnector(context, c.req.valid('json')) }, 201),
  );

  routes.get('/network-connectors/:name', async (c) =>
    c.json({ networkConnector: await getNetworkConnector(context, c.req.param('name')) }),
  );

  routes.put('/network-connectors/:name', validate('json', updateSchema), async (c) => {
    await updateNetworkConnector(context, c.req.param('name'), c.req.valid('json'));
    return c.body(null, 204);
  });

  routes.delete('/network-connectors/:name', async (c) => {
    await deleteNetworkConnector(context, c.req.param('name'));
    return c.body(null, 204);
  });

  return routes;
}
