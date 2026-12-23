import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { createGroupInstancesService } from './group-instances-service.js';
import {
  groupParam,
  launchTemplateSchema,
  nameSchema,
  wholeNumberSchema,
} from './group-schemas.js';
import { createInstanceRefreshService } from './instance-refresh-service.js';
import {
  createLifecycleService,
  LIFECYCLE_TRANSITIONS,
  WARM_POOL_STATES,
} from './lifecycle-service.js';

// Auto Scaling limits: 20 instances per attach, detach and standby call, 50 per protection call
const MAX_MOVED_INSTANCES = 20;
const MAX_PROTECTED_INSTANCES = 50;
const MIN_HEARTBEAT_TIMEOUT = 30;
const MAX_HEARTBEAT_TIMEOUT = 7200;
const MAX_METADATA_LENGTH = 1023;
const MAX_MIN_HEALTHY_PERCENTAGE = 100;
const MAX_HEALTHY_PERCENTAGE = 200;

const instanceIdSchema = z.string().regex(/^i-[0-9a-f]+$/, 'Expected an instance ID');
const movedInstanceIdsSchema = z.array(instanceIdSchema).min(1).max(MAX_MOVED_INSTANCES);
const joiningInstancesSchema = z.object({ instanceIds: movedInstanceIdsSchema });
const leavingInstancesSchema = z.object({
  instanceIds: movedInstanceIdsSchema,
  decrementDesiredCapacity: z.boolean(),
});
const protectionSchema = z.object({
  instanceIds: z.array(instanceIdSchema).min(1).max(MAX_PROTECTED_INSTANCES),
  protected: z.boolean(),
});

const startRefreshSchema = z
  .object({
    minHealthyPercentage: wholeNumberSchema.max(MAX_MIN_HEALTHY_PERCENTAGE),
    maxHealthyPercentage: z.number().int().min(100).max(MAX_HEALTHY_PERCENTAGE),
    instanceWarmup: wholeNumberSchema.optional(),
    skipMatching: z.boolean(),
    autoRollback: z.boolean(),
    launchTemplate: launchTemplateSchema.optional(),
  })
  .refine(
    (refresh) =>
      refresh.maxHealthyPercentage - refresh.minHealthyPercentage <= MAX_MIN_HEALTHY_PERCENTAGE,
    {
      path: ['maxHealthyPercentage'],
      message: 'The two percentages can be at most 100 apart',
    },
  );

const lifecycleHookParam = groupParam.extend({ lifecycleHookName: nameSchema });
const lifecycleHookSchema = z.object({
  name: nameSchema.regex(
    /^[A-Za-z0-9_/-]+$/,
    'Use only the letters A-Z and a-z, digits, hyphens, underscores and slashes.',
  ),
  transition: z.enum(LIFECYCLE_TRANSITIONS),
  heartbeatTimeout: z.number().int().min(MIN_HEARTBEAT_TIMEOUT).max(MAX_HEARTBEAT_TIMEOUT),
  defaultResult: z.enum(['CONTINUE', 'ABANDON']),
  notificationMetadata: z.string().min(1).max(MAX_METADATA_LENGTH).optional(),
});

const warmPoolSchema = z.object({
  minSize: wholeNumberSchema,
  maxPreparedCapacity: wholeNumberSchema.optional(),
  poolState: z.enum(WARM_POOL_STATES),
  reuseOnScaleIn: z.boolean(),
});

const warmPoolChangesSchema = warmPoolSchema.partial().extend({
  maxPreparedCapacity: wholeNumberSchema.nullable().optional(),
});

/**
 * What happens to the instances of a group: joining and leaving it, standby, scale-in
 * protection, instance refreshes, lifecycle hooks and the warm pool.
 */
export function createGroupInstancesRoutes(clients: Ec2Context) {
  const instances = createGroupInstancesService(clients.autoScaling);
  const refreshes = createInstanceRefreshService(clients.autoScaling);
  const lifecycle = createLifecycleService(clients.autoScaling);
  return new Hono()
    .post(
      '/:autoScalingGroupName/instances/attach',
      validate('param', groupParam),
      validate('json', joiningInstancesSchema),
      async (context) => {
        await instances.attachInstances(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json').instanceIds,
        );
        return context.body(null, 204);
      },
    )
    .post(
      '/:autoScalingGroupName/instances/detach',
      validate('param', groupParam),
      validate('json', leavingInstancesSchema),
      async (context) => {
        await instances.detachInstances(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .post(
      '/:autoScalingGroupName/instances/enter-standby',
      validate('param', groupParam),
      validate('json', leavingInstancesSchema),
      async (context) => {
        await instances.enterStandby(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .post(
      '/:autoScalingGroupName/instances/exit-standby',
      validate('param', groupParam),
      validate('json', joiningInstancesSchema),
      async (context) => {
        await instances.exitStandby(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json').instanceIds,
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:autoScalingGroupName/instances/scale-in-protection',
      validate('param', groupParam),
      validate('json', protectionSchema),
      async (context) => {
        const input = context.req.valid('json');
        await instances.setScaleInProtection(
          context.req.valid('param').autoScalingGroupName,
          input.instanceIds,
          input.protected,
        );
        return context.body(null, 204);
      },
    )
    .get(
      '/:autoScalingGroupName/instance-refreshes',
      validate('param', groupParam),
      async (context) =>
        context.json({
          instanceRefreshes: await refreshes.listInstanceRefreshes(
            context.req.valid('param').autoScalingGroupName,
          ),
        }),
    )
    .post(
      '/:autoScalingGroupName/instance-refreshes',
      validate('param', groupParam),
      validate('json', startRefreshSchema),
      async (context) =>
        context.json(
          {
            instanceRefreshId: await refreshes.startInstanceRefresh(
              context.req.valid('param').autoScalingGroupName,
              context.req.valid('json'),
            ),
          },
          201,
        ),
    )
    .post(
      '/:autoScalingGroupName/instance-refreshes/cancel',
      validate('param', groupParam),
      async (context) => {
        await refreshes.cancelInstanceRefresh(context.req.valid('param').autoScalingGroupName);
        return context.body(null, 204);
      },
    )
    .post(
      '/:autoScalingGroupName/instance-refreshes/rollback',
      validate('param', groupParam),
      async (context) => {
        await refreshes.rollBackInstanceRefresh(context.req.valid('param').autoScalingGroupName);
        return context.body(null, 204);
      },
    )
    .get('/:autoScalingGroupName/lifecycle-hooks', validate('param', groupParam), async (context) =>
      context.json({
        lifecycleHooks: await lifecycle.listLifecycleHooks(
          context.req.valid('param').autoScalingGroupName,
        ),
      }),
    )
    .post(
      '/:autoScalingGroupName/lifecycle-hooks',
      validate('param', groupParam),
      validate('json', lifecycleHookSchema),
      async (context) => {
        const input = context.req.valid('json');
        await lifecycle.createLifecycleHook(context.req.valid('param').autoScalingGroupName, input);
        return context.json({ lifecycleHook: { name: input.name } }, 201);
      },
    )
    .patch(
      '/:autoScalingGroupName/lifecycle-hooks/:lifecycleHookName',
      validate('param', lifecycleHookParam),
      validate('json', lifecycleHookSchema.omit({ name: true }).partial()),
      async (context) => {
        const { autoScalingGroupName, lifecycleHookName } = context.req.valid('param');
        await lifecycle.updateLifecycleHook(
          autoScalingGroupName,
          lifecycleHookName,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .delete(
      '/:autoScalingGroupName/lifecycle-hooks/:lifecycleHookName',
      validate('param', lifecycleHookParam),
      async (context) => {
        const { autoScalingGroupName, lifecycleHookName } = context.req.valid('param');
        await lifecycle.deleteLifecycleHook(autoScalingGroupName, lifecycleHookName);
        return context.body(null, 204);
      },
    )
    .get('/:autoScalingGroupName/warm-pool', validate('param', groupParam), async (context) =>
      context.json({
        warmPool: await lifecycle.getWarmPool(context.req.valid('param').autoScalingGroupName),
      }),
    )
    .post(
      '/:autoScalingGroupName/warm-pool',
      validate('param', groupParam),
      validate('json', warmPoolSchema),
      async (context) => {
        const { autoScalingGroupName } = context.req.valid('param');
        await lifecycle.createWarmPool(autoScalingGroupName, context.req.valid('json'));
        return context.json({ warmPool: await lifecycle.getWarmPool(autoScalingGroupName) }, 201);
      },
    )
    .patch(
      '/:autoScalingGroupName/warm-pool',
      validate('param', groupParam),
      validate('json', warmPoolChangesSchema),
      async (context) => {
        await lifecycle.updateWarmPool(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .delete('/:autoScalingGroupName/warm-pool', validate('param', groupParam), async (context) => {
      await lifecycle.deleteWarmPool(context.req.valid('param').autoScalingGroupName);
      return context.body(null, 204);
    });
}
