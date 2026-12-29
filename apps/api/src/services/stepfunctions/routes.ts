import { Hono } from 'hono';
import type { z } from 'zod';
import { validate } from '../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../shared/metrics-query.js';
import {
  countExecutions,
  getExecution,
  getExecutionStateMachine,
  listExecutionEvents,
  listExecutions,
  redriveExecution,
  startExecution,
  startSyncExecution,
  stopExecution,
} from './executions-service.js';
import { listLogGroupNames } from './log-groups.js';
import { getStateMachineMetrics } from './metrics-service.js';
import {
  aliasParams,
  createAliasSchema,
  createRoleSchema,
  createStateMachineSchema,
  eventsQuerySchema,
  executionParams,
  listExecutionsSchema,
  publishVersionSchema,
  roleParams,
  rolePermissionsSchema,
  setTagsSchema,
  startExecutionSchema,
  stateMachineParams,
  stateMachinesQuery,
  stopExecutionSchema,
  updateAliasSchema,
  updateStateMachineSchema,
  validateDefinitionSchema,
  versionParams,
} from './schemas.js';
import {
  createExecutionRole,
  deleteExecutionRole,
  listExecutionRoles,
  type NewRoleUsage,
  previewPermissions,
} from './service-roles.js';
import type { StepFunctionsContext } from './stepfunctions-common.js';
import {
  createStateMachine,
  deleteStateMachine,
  getStateMachine,
  listStateMachines,
  listStateMachinesOfFunction,
  setStateMachineTags,
  updateStateMachine,
  validateDefinition,
} from './stepfunctions-service.js';
import {
  createAlias,
  deleteAlias,
  deleteVersion,
  getAlias,
  getVersion,
  listAliases,
  listVersions,
  publishVersion,
  updateAlias,
} from './versions-service.js';

const STATE_MACHINE = '/state-machines/:name';
const VERSION = `${STATE_MACHINE}/versions/:version`;
const ALIAS = `${STATE_MACHINE}/aliases/:alias`;
const EXECUTION = `${STATE_MACHINE}/executions/:execution`;

function toRoleUsage({
  features,
  kmsKeyId,
  ...usage
}: z.output<typeof rolePermissionsSchema>): NewRoleUsage {
  return {
    ...usage,
    writesLogs: features.includes('logging'),
    isTracingEnabled: features.includes('tracing'),
    kmsKeyId: kmsKeyId || null,
  };
}

function createRoleRoutes(context: StepFunctionsContext) {
  return new Hono()
    .get('/service-roles', async (c) => c.json({ roles: await listExecutionRoles(context.iam()) }))
    .post('/service-roles', validate('json', createRoleSchema), async (c) => {
      const { roleName, ...usage } = c.req.valid('json');
      const role = await createExecutionRole(context, roleName, toRoleUsage(usage));
      return c.json({ role }, 201);
    })
    .delete('/service-roles/:roleName', validate('param', roleParams), async (c) => {
      await deleteExecutionRole(context.iam(), c.req.valid('param').roleName);
      return c.body(null, 204);
    })
    .post('/role-permissions', validate('json', rolePermissionsSchema), async (c) =>
      c.json({ permissions: await previewPermissions(context, toRoleUsage(c.req.valid('json'))) }),
    );
}

function createStateMachineRoutes(context: StepFunctionsContext) {
  return new Hono()
    .get('/state-machines', validate('query', stateMachinesQuery), async (c) => {
      const { functionName } = c.req.valid('query');
      return functionName === undefined
        ? c.json({ stateMachines: await listStateMachines(context) })
        : c.json(await listStateMachinesOfFunction(context, functionName));
    })
    .post('/state-machines', validate('json', createStateMachineSchema), async (c) =>
      c.json({ stateMachine: await createStateMachine(context, c.req.valid('json')) }, 201),
    )
    .get('/execution-counts', async (c) => c.json({ counts: await countExecutions(context) }))
    .post('/definition-checks', validate('json', validateDefinitionSchema), async (c) => {
      const { definition, type } = c.req.valid('json');
      return c.json({ validation: await validateDefinition(context, definition, type) });
    })
    .get(STATE_MACHINE, validate('param', stateMachineParams), async (c) =>
      c.json({ stateMachine: await getStateMachine(context, c.req.valid('param').name) }),
    )
    .patch(
      STATE_MACHINE,
      validate('param', stateMachineParams),
      validate('json', updateStateMachineSchema),
      async (c) => {
        await updateStateMachine(context, c.req.valid('param').name, c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .delete(STATE_MACHINE, validate('param', stateMachineParams), async (c) => {
      await deleteStateMachine(context, c.req.valid('param').name);
      return c.body(null, 204);
    })
    .put(
      `${STATE_MACHINE}/tags`,
      validate('param', stateMachineParams),
      validate('json', setTagsSchema),
      async (c) => {
        await setStateMachineTags(context, c.req.valid('param').name, c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .get(
      `${STATE_MACHINE}/metrics`,
      validate('param', stateMachineParams),
      validate('query', metricsQuerySchema),
      async (c) =>
        c.json({
          metrics: await getStateMachineMetrics(
            context,
            c.req.valid('param').name,
            toMetricWindow(c.req.valid('query')),
          ),
        }),
    );
}

function createVersionRoutes(context: StepFunctionsContext) {
  return new Hono()
    .get(`${STATE_MACHINE}/versions`, validate('param', stateMachineParams), async (c) =>
      c.json({ versions: await listVersions(context, c.req.valid('param').name) }),
    )
    .post(
      `${STATE_MACHINE}/versions`,
      validate('param', stateMachineParams),
      validate('json', publishVersionSchema),
      async (c) => {
        const { description } = c.req.valid('json');
        const version = await publishVersion(context, c.req.valid('param').name, description);
        return c.json({ version }, 201);
      },
    )
    .get(VERSION, validate('param', versionParams), async (c) => {
      const { name, version } = c.req.valid('param');
      return c.json({ version: await getVersion(context, name, version) });
    })
    .delete(VERSION, validate('param', versionParams), async (c) => {
      const { name, version } = c.req.valid('param');
      await deleteVersion(context, name, version);
      return c.body(null, 204);
    })
    .get(`${STATE_MACHINE}/aliases`, validate('param', stateMachineParams), async (c) =>
      c.json({ aliases: await listAliases(context, c.req.valid('param').name) }),
    )
    .post(
      `${STATE_MACHINE}/aliases`,
      validate('param', stateMachineParams),
      validate('json', createAliasSchema),
      async (c) => {
        const alias = await createAlias(context, c.req.valid('param').name, c.req.valid('json'));
        return c.json({ alias }, 201);
      },
    )
    .get(ALIAS, validate('param', aliasParams), async (c) => {
      const { name, alias } = c.req.valid('param');
      return c.json({ alias: await getAlias(context, name, alias) });
    })
    .patch(
      ALIAS,
      validate('param', aliasParams),
      validate('json', updateAliasSchema),
      async (c) => {
        const { name, alias } = c.req.valid('param');
        await updateAlias(context, name, alias, c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .delete(ALIAS, validate('param', aliasParams), async (c) => {
      const { name, alias } = c.req.valid('param');
      await deleteAlias(context, name, alias);
      return c.body(null, 204);
    });
}

function createExecutionRoutes(context: StepFunctionsContext) {
  return new Hono()
    .get(
      `${STATE_MACHINE}/executions`,
      validate('param', stateMachineParams),
      validate('query', listExecutionsSchema),
      async (c) =>
        c.json(await listExecutions(context, c.req.valid('param').name, c.req.valid('query'))),
    )
    .post(
      `${STATE_MACHINE}/executions`,
      validate('param', stateMachineParams),
      validate('json', startExecutionSchema),
      async (c) => {
        const { name } = c.req.valid('param');
        return c.json({ execution: await startExecution(context, name, c.req.valid('json')) }, 201);
      },
    )
    .post(
      `${STATE_MACHINE}/sync-executions`,
      validate('param', stateMachineParams),
      validate('json', startExecutionSchema),
      async (c) => {
        const { name } = c.req.valid('param');
        const execution = await startSyncExecution(context, name, c.req.valid('json'));
        return c.json({ execution }, 201);
      },
    )
    .get(EXECUTION, validate('param', executionParams), async (c) => {
      const { name, execution } = c.req.valid('param');
      return c.json({ execution: await getExecution(context, name, execution) });
    })
    .get(`${EXECUTION}/state-machine`, validate('param', executionParams), async (c) => {
      const { name, execution } = c.req.valid('param');
      return c.json({ stateMachine: await getExecutionStateMachine(context, name, execution) });
    })
    .get(
      `${EXECUTION}/events`,
      validate('param', executionParams),
      validate('query', eventsQuerySchema),
      async (c) => {
        const { name, execution } = c.req.valid('param');
        const { nextToken } = c.req.valid('query');
        return c.json(await listExecutionEvents(context, name, execution, nextToken));
      },
    )
    .post(
      `${EXECUTION}/stop`,
      validate('param', executionParams),
      validate('json', stopExecutionSchema),
      async (c) => {
        const { name, execution } = c.req.valid('param');
        await stopExecution(context, name, execution, c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .post(`${EXECUTION}/redrive`, validate('param', executionParams), async (c) => {
      const { name, execution } = c.req.valid('param');
      await redriveExecution(context, name, execution);
      return c.body(null, 204);
    });
}

export function createStepFunctionsRoutes(context: StepFunctionsContext) {
  return new Hono()
    .get('/log-groups', async (c) => c.json({ logGroups: await listLogGroupNames(context.logs()) }))
    .route('/', createRoleRoutes(context))
    .route('/', createStateMachineRoutes(context))
    .route('/', createVersionRoutes(context))
    .route('/', createExecutionRoutes(context));
}
