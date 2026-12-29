import { Hono } from 'hono';
import { validate } from '../../validation.js';
import type { ServiceRole } from '../shared/service-role.js';
import type { ChangeSetsService } from './change-sets-service.js';
import type { DriftService } from './drift-service.js';
import type { ExportsService } from './exports-service.js';
import {
  continueRollbackSchema,
  createChangeSetSchema,
  createStackChangeSetSchema,
  createStackSchema,
  deleteStackSchema,
  executeChangeSetSchema,
  operationSchema,
  stacksQuerySchema,
  storeTemplateSchema,
  templateQuerySchema,
  templateSummarySchema,
  terminationProtectionSchema,
  updateStackSchema,
} from './schemas.js';
import type { StacksService } from './stacks-service.js';
import type { TemplateStore } from './template-source.js';
import type { TemplatesService } from './templates-service.js';

export interface CloudFormationServices {
  stacks: StacksService;
  changeSets: ChangeSetsService;
  templates: TemplatesService;
  templateStore: TemplateStore;
  exports: ExportsService;
  drift: DriftService;
  listServiceRoles: () => Promise<ServiceRole[]>;
}

/** The ID of a stack or a change set is an ARN with slashes, so it is one URL-encoded segment. */
function createStackRoutes({ stacks, templates, drift }: CloudFormationServices) {
  return new Hono()
    .get('/', validate('query', stacksQuerySchema), async (context) => {
      const { resourceType } = context.req.valid('query');
      return context.json({
        stacks: await (resourceType ? stacks.listStacksWith(resourceType) : stacks.listStacks()),
      });
    })
    .post('/', validate('json', createStackSchema), async (context) =>
      context.json({ stack: await stacks.createStack(context.req.valid('json')) }, 201),
    )
    .get('/:stackId', async (context) =>
      context.json({ stack: await stacks.getStack(context.req.param('stackId')) }),
    )
    .put('/:stackId', validate('json', updateStackSchema), async (context) =>
      context.json({
        stack: await stacks.updateStack(context.req.param('stackId'), context.req.valid('json')),
      }),
    )
    .post('/:stackId/delete', validate('json', deleteStackSchema), async (context) => {
      await stacks.deleteStack(context.req.param('stackId'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .get('/:stackId/policy', async (context) =>
      context.json({ policy: await stacks.getStackPolicy(context.req.param('stackId')) }),
    )
    .get('/:stackId/events', async (context) =>
      context.json(await stacks.listEvents(context.req.param('stackId'))),
    )
    .get('/:stackId/resources', async (context) =>
      context.json({ resources: await stacks.listResources(context.req.param('stackId')) }),
    )
    .get('/:stackId/template', validate('query', templateQuerySchema), async (context) =>
      context.json({
        template: await templates.getTemplate(
          { stackId: context.req.param('stackId') },
          context.req.valid('query').stage,
        ),
      }),
    )
    .put(
      '/:stackId/termination-protection',
      validate('json', terminationProtectionSchema),
      async (context) => {
        await stacks.setTerminationProtection(
          context.req.param('stackId'),
          context.req.valid('json').enabled,
        );
        return context.body(null, 204);
      },
    )
    .post('/:stackId/cancel-update', validate('json', operationSchema), async (context) => {
      await stacks.cancelUpdate(
        context.req.param('stackId'),
        context.req.valid('json').clientRequestToken,
      );
      return context.body(null, 204);
    })
    .post(
      '/:stackId/continue-rollback',
      validate('json', continueRollbackSchema),
      async (context) => {
        await stacks.continueUpdateRollback(
          context.req.param('stackId'),
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .post('/:stackId/rollback', validate('json', operationSchema), async (context) => {
      await stacks.rollbackStack(
        context.req.param('stackId'),
        context.req.valid('json').clientRequestToken,
      );
      return context.body(null, 204);
    })
    .post('/:stackId/drift-detections', async (context) =>
      context.json({ detection: await drift.detectDrift(context.req.param('stackId')) }, 201),
    )
    .get('/:stackId/resource-drifts', async (context) =>
      context.json({
        resourceDrifts: await drift.listResourceDrifts(context.req.param('stackId')),
      }),
    );
}

function createChangeSetRoutes({ changeSets, templates }: CloudFormationServices) {
  return new Hono()
    .get('/:stackId/change-sets', async (context) =>
      context.json({ changeSets: await changeSets.listChangeSets(context.req.param('stackId')) }),
    )
    .post('/:stackId/change-sets', validate('json', createChangeSetSchema), async (context) => {
      const { loaded, ...input } = context.req.valid('json');
      const changeSet = await changeSets.createChangeSet(
        { kind: 'existing', stackId: context.req.param('stackId'), loaded },
        input,
      );
      return context.json({ changeSet }, 201);
    })
    .get('/:stackId/change-sets/:changeSetId', async (context) => {
      const { stackId, changeSetId } = context.req.param();
      return context.json({ changeSet: await changeSets.getChangeSet(stackId, changeSetId) });
    })
    .delete('/:stackId/change-sets/:changeSetId', async (context) => {
      const { stackId, changeSetId } = context.req.param();
      await changeSets.deleteChangeSet(stackId, changeSetId);
      return context.body(null, 204);
    })
    .post(
      '/:stackId/change-sets/:changeSetId/execute',
      validate('json', executeChangeSetSchema),
      async (context) => {
        await changeSets.executeChangeSet(
          context.req.param('stackId'),
          context.req.param('changeSetId'),
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .get(
      '/:stackId/change-sets/:changeSetId/template',
      validate('query', templateQuerySchema),
      async (context) =>
        context.json({
          template: await templates.getTemplate(
            {
              stackId: context.req.param('stackId'),
              changeSetId: context.req.param('changeSetId'),
            },
            context.req.valid('query').stage,
          ),
        }),
    );
}

export function createCloudFormationRoutes(services: CloudFormationServices) {
  const { changeSets, drift, exports, listServiceRoles, templates, templateStore } = services;
  return new Hono()
    .route('/stacks', createStackRoutes(services))
    .route('/stacks', createChangeSetRoutes(services))
    .post('/change-sets', validate('json', createStackChangeSetSchema), async (context) => {
      const { stackName, ...input } = context.req.valid('json');
      const changeSet = await changeSets.createChangeSet({ kind: 'new', stackName }, input);
      return context.json({ changeSet }, 201);
    })
    .get('/drift-detections/:detectionId', async (context) =>
      context.json({
        detection: await drift.getDriftDetection(context.req.param('detectionId')),
      }),
    )
    .post('/template-summary', validate('json', templateSummarySchema), async (context) =>
      context.json({
        summary: await templates.summarizeTemplate(context.req.valid('json').template),
      }),
    )
    .post('/templates', validate('json', storeTemplateSchema), async (context) =>
      context.json({ template: await templateStore.storeTemplate(context.req.valid('json')) }, 201),
    )
    .get('/exports', async (context) => context.json({ exports: await exports.listExports() }))
    .get('/exports/:name/imports', async (context) =>
      context.json({ stackNames: await exports.listImports(context.req.param('name')) }),
    )
    .get('/service-roles', async (context) => context.json({ roles: await listServiceRoles() }));
}
