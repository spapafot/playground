import type { RegisterTaskDefinitionCommandInput } from '@aws-sdk/client-ecs';
import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { EcsContext } from '../ecs-context.js';
import {
  familyParamSchema,
  familyStatusQuerySchema,
  registerQuerySchema,
  registerTaskDefinitionSchema,
  revisionParamSchema,
  tagsBodySchema,
} from './task-definitions-schemas.js';
import {
  deleteTaskDefinition,
  deregisterTaskDefinition,
  getTaskDefinition,
  listRevisions,
  listTaskDefinitionFamilies,
  registerTaskDefinition,
  setTaskDefinitionTags,
} from './task-definitions-service.js';

/** Task definition families and revisions (/task-definitions). */
export function createTaskDefinitionsRoutes(context: EcsContext): Hono {
  return new Hono()
    .get('/task-definitions', validate('query', familyStatusQuerySchema), async (c) =>
      c.json({
        families: await listTaskDefinitionFamilies(context, c.req.valid('query').status),
      }),
    )
    .post(
      '/task-definitions',
      validate('query', registerQuerySchema),
      validate('json', registerTaskDefinitionSchema),
      async (c) => {
        // The schema checks the members Playground relies on and lets the rest through
        const input = c.req.valid('json') as RegisterTaskDefinitionCommandInput;
        const { createLogGroups } = c.req.valid('query');
        return c.json(await registerTaskDefinition(context, input, { createLogGroups }), 201);
      },
    )
    .get('/task-definitions/:family', validate('param', familyParamSchema), async (c) =>
      c.json({ revisions: await listRevisions(context, c.req.valid('param').family) }),
    )
    .get(
      '/task-definitions/:family/:revision',
      validate('param', revisionParamSchema),
      async (c) => {
        const { family, revision } = c.req.valid('param');
        return c.json(await getTaskDefinition(context, family, revision));
      },
    )
    .post(
      '/task-definitions/:family/:revision/deregister',
      validate('param', revisionParamSchema),
      async (c) => {
        const { family, revision } = c.req.valid('param');
        return c.json({
          taskDefinition: await deregisterTaskDefinition(context, family, revision),
        });
      },
    )
    .delete(
      '/task-definitions/:family/:revision',
      validate('param', revisionParamSchema),
      async (c) => {
        const { family, revision } = c.req.valid('param');
        await deleteTaskDefinition(context, family, revision);
        return c.body(null, 204);
      },
    )
    .put(
      '/task-definitions/:family/:revision/tags',
      validate('param', revisionParamSchema),
      validate('json', tagsBodySchema),
      async (c) => {
        const { family, revision } = c.req.valid('param');
        await setTaskDefinitionTags(context, family, revision, c.req.valid('json').tags);
        return c.body(null, 204);
      },
    );
}
