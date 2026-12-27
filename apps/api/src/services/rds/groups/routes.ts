import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import type { RdsAreaRoutes, RdsContext } from '../rds-context.js';
import {
  addOption,
  copyOptionGroup,
  createOptionGroup,
  deleteOptionGroup,
  getOptionGroup,
  listAvailableOptions,
  listOptionGroups,
  modifyOption,
  removeOptions,
} from './option-groups-service.js';
import {
  copyParameterGroup,
  createParameterGroup,
  deleteParameterGroup,
  getParameterGroup,
  listParameterGroups,
  listParameters,
  modifyParameters,
  type ParameterGroupKind,
  resetParameters,
} from './parameter-groups-service.js';
import {
  createSubnetGroup,
  deleteSubnetGroup,
  getSubnetGroup,
  listSubnetGroups,
  modifySubnetGroup,
} from './subnet-groups-service.js';

const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 255;
const MAX_FAMILY_LENGTH = 255;
const MAX_ENGINE_LENGTH = 50;
const MAX_VERSION_LENGTH = 50;
const MAX_SUBNETS = 50;
// The largest catalog the emulator serves has about 80 parameters per group
const MAX_PARAMETERS_PER_REQUEST = 500;
const MAX_PARAMETER_VALUE_LENGTH = 4096;
const MAX_OPTIONS_PER_REQUEST = 50;
const MIN_OPTION_PORT = 1150;
const MAX_PORT = 65535;
const MAX_SECURITY_GROUPS = 50;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

// "Must contain from 1 to 255 characters. Alphanumeric characters, spaces, hyphens,
// underscores, and periods are allowed."
const SUBNET_GROUP_NAME_PATTERN = /^[A-Za-z0-9 ._-]+$/;
const SUBNET_ID_PATTERN = /^subnet-[0-9a-f]+$/;
const SECURITY_GROUP_ID_PATTERN = /^sg-[0-9a-f]+$/;
// Parameter and option group names: a letter first, letters, digits and hyphens, no trailing
// hyphen and no two hyphens in a row
const GROUP_IDENTIFIER_PATTERN = /^[A-Za-z](?:-?[A-Za-z0-9])*$/;

const description = z.string().trim().min(1, 'Enter a description').max(MAX_DESCRIPTION_LENGTH);

const groupIdentifier = z
  .string()
  .max(MAX_NAME_LENGTH)
  .regex(
    GROUP_IDENTIFIER_PATTERN,
    'Begin with a letter; use letters, digits and single hyphens; do not end with a hyphen',
  );

const subnetIds = z
  .array(z.string().regex(SUBNET_ID_PATTERN, 'Not a subnet id'))
  .min(1)
  .max(MAX_SUBNETS);

const createSubnetGroupSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_NAME_LENGTH)
    .regex(SUBNET_GROUP_NAME_PATTERN, 'Use letters, digits, spaces, hyphens, underscores, periods'),
  description,
  subnetIds,
});

const modifySubnetGroupSchema = editBody(
  { description, subnetIds },
  z.object({ description: z.string(), subnetIds: z.array(z.string()) }),
);

const createParameterGroupSchema = z.object({
  name: groupIdentifier,
  family: z.string().min(1).max(MAX_FAMILY_LENGTH),
  description,
});

const copySchema = z.object({ name: groupIdentifier, description });

const modifyParametersSchema = z.object({
  parameters: z
    .array(
      z.object({
        name: z.string().min(1).max(MAX_NAME_LENGTH),
        value: z.string().min(1).max(MAX_PARAMETER_VALUE_LENGTH),
        applyMethod: z.enum(['immediate', 'pending-reboot']),
      }),
    )
    .min(1)
    .max(MAX_PARAMETERS_PER_REQUEST),
});

/** No names resets every parameter of the group. */
const resetParametersSchema = z.object({
  parameterNames: z.array(z.string().min(1).max(MAX_NAME_LENGTH)).max(MAX_PARAMETERS_PER_REQUEST),
});

const createOptionGroupSchema = z.object({
  name: groupIdentifier,
  description,
  engine: z.string().min(1).max(MAX_ENGINE_LENGTH),
  majorEngineVersion: z.string().min(1).max(MAX_VERSION_LENGTH),
});

const optionName = z.string().min(1).max(MAX_NAME_LENGTH);

const optionValuesSchema = z.object({
  port: z.number().int().min(MIN_OPTION_PORT).max(MAX_PORT).optional(),
  securityGroupIds: z
    .array(z.string().regex(SECURITY_GROUP_ID_PATTERN, 'Not a security group id'))
    .max(MAX_SECURITY_GROUPS)
    .optional(),
  settings: z.record(optionName, z.string().max(MAX_PARAMETER_VALUE_LENGTH)).optional(),
  applyImmediately: z.boolean(),
});

const addOptionSchema = optionValuesSchema.extend({ name: optionName });

const modifyOptionSchema = optionValuesSchema
  .extend({
    loaded: z
      .object({
        port: z.number().nullable().optional(),
        securityGroupIds: z.array(z.string()).optional(),
        settings: z.record(z.string(), z.string().nullable()).optional(),
      })
      .optional(),
  })
  .refine(
    ({ port, securityGroupIds, settings = {} }) =>
      port !== undefined || securityGroupIds !== undefined || Object.keys(settings).length > 0,
    'Change at least one value of the option',
  );

const removeOptionsSchema = z.object({
  optionNames: z.array(z.string().min(1).max(MAX_NAME_LENGTH)).min(1).max(MAX_OPTIONS_PER_REQUEST),
  applyImmediately: z.boolean(),
});

function addSubnetGroupRoutes(routes: Hono, context: RdsContext): void {
  routes.get('/subnet-groups', async (c) =>
    c.json({ subnetGroups: await listSubnetGroups(context) }),
  );

  routes.post('/subnet-groups', validate('json', createSubnetGroupSchema), async (c) =>
    c.json({ subnetGroup: await createSubnetGroup(context, c.req.valid('json')) }, HTTP_CREATED),
  );

  routes.get('/subnet-groups/:name', async (c) =>
    c.json({ subnetGroup: await getSubnetGroup(context, c.req.param('name')) }),
  );

  routes.patch('/subnet-groups/:name', validate('json', modifySubnetGroupSchema), async (c) => {
    const input = { name: c.req.param('name'), ...c.req.valid('json') };
    return c.json({ subnetGroup: await modifySubnetGroup(context, input) });
  });

  routes.delete('/subnet-groups/:name', async (c) => {
    await deleteSubnetGroup(context, c.req.param('name'));
    return c.body(null, HTTP_NO_CONTENT);
  });
}

/** The same routes for DB parameter groups and DB cluster parameter groups. */
function addParameterGroupRoutes(
  routes: Hono,
  context: RdsContext,
  prefix: string,
  kind: ParameterGroupKind,
): void {
  routes.get(prefix, async (c) =>
    c.json({ parameterGroups: await listParameterGroups(context, kind) }),
  );

  routes.post(prefix, validate('json', createParameterGroupSchema), async (c) =>
    c.json(
      { parameterGroup: await createParameterGroup(context, kind, c.req.valid('json')) },
      HTTP_CREATED,
    ),
  );

  routes.get(`${prefix}/:name`, async (c) =>
    c.json({ parameterGroup: await getParameterGroup(context, kind, c.req.param('name')) }),
  );

  routes.get(`${prefix}/:name/parameters`, async (c) =>
    c.json({ parameters: await listParameters(context, kind, c.req.param('name')) }),
  );

  routes.patch(
    `${prefix}/:name/parameters`,
    validate('json', modifyParametersSchema),
    async (c) => {
      await modifyParameters(context, kind, c.req.param('name'), c.req.valid('json').parameters);
      return c.body(null, HTTP_NO_CONTENT);
    },
  );

  routes.post(`${prefix}/:name/reset`, validate('json', resetParametersSchema), async (c) => {
    await resetParameters(context, kind, c.req.param('name'), c.req.valid('json').parameterNames);
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.post(`${prefix}/:name/copy`, validate('json', copySchema), async (c) =>
    c.json(
      {
        parameterGroup: await copyParameterGroup(
          context,
          kind,
          c.req.param('name'),
          c.req.valid('json'),
        ),
      },
      HTTP_CREATED,
    ),
  );

  routes.delete(`${prefix}/:name`, async (c) => {
    await deleteParameterGroup(context, kind, c.req.param('name'));
    return c.body(null, HTTP_NO_CONTENT);
  });
}

function addOptionGroupRoutes(routes: Hono, context: RdsContext): void {
  routes.get('/option-groups', async (c) =>
    c.json({ optionGroups: await listOptionGroups(context) }),
  );

  routes.post('/option-groups', validate('json', createOptionGroupSchema), async (c) =>
    c.json({ optionGroup: await createOptionGroup(context, c.req.valid('json')) }, HTTP_CREATED),
  );

  routes.get('/option-groups/:name', async (c) =>
    c.json({ optionGroup: await getOptionGroup(context, c.req.param('name')) }),
  );

  routes.post('/option-groups/:name/copy', validate('json', copySchema), async (c) =>
    c.json(
      { optionGroup: await copyOptionGroup(context, c.req.param('name'), c.req.valid('json')) },
      HTTP_CREATED,
    ),
  );

  routes.get('/option-groups/:name/available-options', async (c) =>
    c.json({ availableOptions: await listAvailableOptions(context, c.req.param('name')) }),
  );

  routes.post('/option-groups/:name/options', validate('json', addOptionSchema), async (c) =>
    c.json(
      { optionGroup: await addOption(context, c.req.param('name'), c.req.valid('json')) },
      HTTP_CREATED,
    ),
  );

  routes.patch(
    '/option-groups/:name/options/:option',
    validate('json', modifyOptionSchema),
    async (c) => {
      const { name, option } = c.req.param();
      return c.json({
        optionGroup: await modifyOption(context, name, option, c.req.valid('json')),
      });
    },
  );

  routes.post(
    '/option-groups/:name/remove-options',
    validate('json', removeOptionsSchema),
    async (c) => {
      const { optionNames, applyImmediately } = c.req.valid('json');
      return c.json({
        optionGroup: await removeOptions(
          context,
          c.req.param('name'),
          optionNames,
          applyImmediately,
        ),
      });
    },
  );

  routes.delete('/option-groups/:name', async (c) => {
    await deleteOptionGroup(context, c.req.param('name'));
    return c.body(null, HTTP_NO_CONTENT);
  });
}

/**
 * The groups area: DB subnet groups, DB and DB cluster parameter groups, option groups. Names
 * arrive as one URL-encoded path segment (they can hold spaces, "." and ":").
 */
export const createGroupsRoutes: RdsAreaRoutes = (context) => {
  const routes = new Hono();
  addSubnetGroupRoutes(routes, context);
  addParameterGroupRoutes(routes, context, '/parameter-groups', 'instance');
  addParameterGroupRoutes(routes, context, '/cluster-parameter-groups', 'cluster');
  addOptionGroupRoutes(routes, context);
  return routes;
};
