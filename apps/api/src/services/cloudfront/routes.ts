import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import { editBody } from '../shared/edit-body.js';
import { afterFinalStep } from '../shared/reported-rollback.js';
import { createBehaviorsService } from './behaviors/behaviors-service.js';
import type { CloudFrontContext } from './cloudfront-context.js';
import {
  behaviorFields,
  errorResponseFields,
  loadedSchema,
  originAccessFields,
  originFields,
  originGroupFields,
  pathPatternSchema,
  settingsFields,
  tagsSchema,
} from './cloudfront-schemas.js';
import { createDistributionsService } from './distributions/distributions-service.js';
import { createErrorResponsesService } from './error-responses/error-responses-service.js';
import { createFunctionRoutes } from './functions/function-routes.js';
import { createInvalidationsService } from './invalidations/invalidations-service.js';
import { createKeyRoutes } from './keys/key-routes.js';
import { createLogDeliveriesService } from './logging/log-deliveries-service.js';
import { createLoggingRoutes } from './logging/logging-routes.js';
import { createOriginAccessService } from './origin-access/origin-access-service.js';
import { createBucketAccessService } from './origins/bucket-access-service.js';
import {
  createOriginOptionsService,
  originOptionKindSchema,
} from './origins/origin-options-service.js';
import { createOriginsService } from './origins/origins-service.js';
import { createPolicyRoutes } from './policies/policy-routes.js';
import { createProtectionsService } from './security/protections-service.js';
import { createSecurityRoutes, webAclChoiceSchema } from './security/security-routes.js';

const CREATED = 201;
const NO_CONTENT = 204;

const createDistributionSchema = z.object({
  name: z.string().min(1).nullable(),
  description: settingsFields.description,
  tags: tagsSchema,
  origin: z.object(originFields),
  behavior: z.object(behaviorFields),
  grantsOriginAccess: z.boolean(),
  webAcl: webAclChoiceSchema,
});
const newBehaviorSchema = z.object({ ...behaviorFields, pathPattern: pathPatternSchema });
const behaviorEditSchema = editBody(behaviorFields, loadedSchema(behaviorFields)).refine(
  (body) => body.loaded !== undefined,
  { path: ['loaded'], message: 'Expected the behavior as it was opened' },
);
const errorCodeSchema = z.object({ errorCode: z.coerce.number().int() });

export function createCloudFrontRoutes(context: CloudFrontContext) {
  const { cloudFront, s3 } = context;
  const originAccess = createOriginAccessService(cloudFront);
  const protections = createProtectionsService(cloudFront, context.waf);
  const distributions = createDistributionsService(cloudFront, s3, originAccess, protections);
  const origins = createOriginsService(cloudFront);
  const bucketAccess = createBucketAccessService(cloudFront, s3);
  const behaviors = createBehaviorsService(cloudFront);
  const errorResponses = createErrorResponsesService(cloudFront);
  const invalidations = createInvalidationsService(cloudFront);
  const originOptions = createOriginOptionsService(context);
  const logDeliveries = createLogDeliveriesService(cloudFront, context.logs);

  const distributionRoutes = new Hono()
    .get('/', async (c) => c.json({ distributions: await distributions.listDistributions() }))
    .post('/', validate('json', createDistributionSchema), async (c) =>
      c.json(
        { distribution: await distributions.createDistribution(c.req.valid('json')) },
        CREATED,
      ),
    )
    .get('/:id', async (c) =>
      c.json({ distribution: await distributions.getDistribution(c.req.param('id')) }),
    )
    .delete('/:id', async (c) => {
      const id = c.req.param('id');
      await distributions.deleteDistribution(id);
      await afterFinalStep('The distribution was deleted. Its log destinations were not:', () =>
        logDeliveries.deleteOwnLogDeliveries(id),
      );
      return c.body(null, NO_CONTENT);
    })
    .put('/:id/state', validate('json', z.object({ isEnabled: z.boolean() })), async (c) => {
      await distributions.setEnabled(c.req.param('id'), c.req.valid('json').isEnabled);
      return c.body(null, NO_CONTENT);
    })
    .put(
      '/:id/settings',
      validate('json', editBody(settingsFields, loadedSchema(settingsFields))),
      async (c) => {
        await distributions.updateSettings(c.req.param('id'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .put(
      '/:id/tags',
      validate(
        'json',
        z.object({ tags: tagsSchema, loaded: z.record(z.string(), z.string()).optional() }),
      ),
      async (c) => {
        await distributions.updateTags(c.req.param('id'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    );

  const originRoutes = new Hono()
    .post('/:id/origins', validate('json', z.object(originFields)), async (c) => {
      const origin = c.req.valid('json');
      await origins.addOrigin(c.req.param('id'), origin);
      return c.json({ origin: { id: origin.id } }, CREATED);
    })
    .put(
      '/:id/origins',
      validate('json', editBody(originFields, loadedSchema(originFields))),
      async (c) => {
        await origins.updateOrigin(c.req.param('id'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .delete('/:id/origins/:originId', async (c) => {
      await origins.deleteOrigin(c.req.param('id'), c.req.param('originId'));
      return c.body(null, NO_CONTENT);
    })
    .get('/:id/origins/:originId/bucket-access', async (c) =>
      c.json({
        bucketAccess: await bucketAccess.getBucketAccess(
          c.req.param('id'),
          c.req.param('originId'),
        ),
      }),
    )
    .post('/:id/origins/:originId/bucket-access', async (c) => {
      await bucketAccess.grantBucketAccess(c.req.param('id'), c.req.param('originId'));
      return c.body(null, NO_CONTENT);
    })
    .post('/:id/origin-groups', validate('json', z.object(originGroupFields)), async (c) => {
      const originGroup = c.req.valid('json');
      await origins.addOriginGroup(c.req.param('id'), originGroup);
      return c.json({ originGroup: { id: originGroup.id } }, CREATED);
    })
    .put(
      '/:id/origin-groups',
      validate('json', editBody(originGroupFields, loadedSchema(originGroupFields))),
      async (c) => {
        await origins.updateOriginGroup(c.req.param('id'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .delete('/:id/origin-groups/:groupId', async (c) => {
      await origins.deleteOriginGroup(c.req.param('id'), c.req.param('groupId'));
      return c.body(null, NO_CONTENT);
    });

  const behaviorRoutes = new Hono()
    .post('/:id/behaviors', validate('json', newBehaviorSchema), async (c) => {
      const behavior = c.req.valid('json');
      await behaviors.addBehavior(c.req.param('id'), behavior);
      return c.json({ behavior: { pathPattern: behavior.pathPattern } }, CREATED);
    })
    .put('/:id/behaviors', validate('json', behaviorEditSchema), async (c) => {
      const { loaded, ...edited } = c.req.valid('json');
      await behaviors.updateBehavior(c.req.param('id'), { ...edited, loaded: loaded ?? edited });
      return c.body(null, NO_CONTENT);
    })
    // A path pattern has slashes and stars, so it is no part of the path
    .delete(
      '/:id/behaviors',
      validate('query', z.object({ pathPattern: z.string().min(1) })),
      async (c) => {
        await behaviors.deleteBehavior(c.req.param('id'), c.req.valid('query').pathPattern);
        return c.body(null, NO_CONTENT);
      },
    )
    .put(
      '/:id/behavior-order',
      validate(
        'json',
        z.object({ pathPatterns: z.array(z.string()), loaded: z.array(z.string()) }),
      ),
      async (c) => {
        await behaviors.reorderBehaviors(c.req.param('id'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .post('/:id/error-responses', validate('json', z.object(errorResponseFields)), async (c) => {
      const errorResponse = c.req.valid('json');
      await errorResponses.addErrorResponse(c.req.param('id'), errorResponse);
      return c.json({ errorResponse: { errorCode: errorResponse.errorCode } }, CREATED);
    })
    .put(
      '/:id/error-responses',
      validate('json', editBody(errorResponseFields, loadedSchema(errorResponseFields))),
      async (c) => {
        await errorResponses.updateErrorResponse(c.req.param('id'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .delete('/:id/error-responses/:errorCode', validate('param', errorCodeSchema), async (c) => {
      await errorResponses.deleteErrorResponse(c.req.param('id'), c.req.valid('param').errorCode);
      return c.body(null, NO_CONTENT);
    });

  const invalidationRoutes = new Hono()
    .get('/:id/invalidations', async (c) =>
      c.json({ invalidations: await invalidations.listInvalidations(c.req.param('id')) }),
    )
    .post(
      '/:id/invalidations',
      validate('json', z.object({ paths: z.array(z.string().min(1)).min(1) })),
      async (c) => {
        const { paths } = c.req.valid('json');
        const invalidation = await invalidations.createInvalidation(c.req.param('id'), paths);
        return c.json({ invalidation }, CREATED);
      },
    )
    .get('/:id/invalidations/:invalidationId', async (c) =>
      c.json({
        invalidation: await invalidations.getInvalidation(
          c.req.param('id'),
          c.req.param('invalidationId'),
        ),
      }),
    );

  const originAccessRoutes = new Hono()
    .get('/', async (c) =>
      c.json({ originAccessControls: await originAccess.listOriginAccessControls() }),
    )
    .post('/', validate('json', z.object(originAccessFields)), async (c) => {
      const created = await originAccess.createOriginAccessControl(c.req.valid('json'));
      return c.json({ originAccessControl: created }, CREATED);
    })
    .get('/:id', async (c) =>
      c.json({ originAccessControl: await originAccess.getOriginAccessControl(c.req.param('id')) }),
    )
    .put(
      '/:id',
      validate('json', editBody(originAccessFields, loadedSchema(originAccessFields))),
      async (c) => {
        await originAccess.updateOriginAccessControl(c.req.param('id'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .delete('/:id', async (c) => {
      await originAccess.deleteOriginAccessControl(c.req.param('id'));
      return c.body(null, NO_CONTENT);
    });

  const routes = new Hono()
    .route('/distributions', distributionRoutes)
    .route('/distributions', originRoutes)
    .route('/distributions', behaviorRoutes)
    .route('/distributions', invalidationRoutes)
    .route('/distributions', createSecurityRoutes(cloudFront, protections))
    .route('/distributions', createLoggingRoutes(cloudFront, logDeliveries))
    .get('/web-acls', async (c) => c.json({ webAcls: await protections.listWebAcls() }))
    .route('/origin-access-controls', originAccessRoutes)
    .route('/', createPolicyRoutes(cloudFront))
    .route('/functions', createFunctionRoutes(cloudFront))
    .route('/', createKeyRoutes(cloudFront))
    .get('/origin-options/:kind', validate('param', originOptionKindSchema), async (c) =>
      c.json({
        originOptions: await originOptions.listOriginOptions(c.req.valid('param').kind),
      }),
    );

  return { routes, countResources: distributions.countDistributions };
}
