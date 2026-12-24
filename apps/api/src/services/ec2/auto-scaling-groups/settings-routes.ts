import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { Ec2Context } from '../ec2-context.js';
import { getGroupMetrics } from './group-metrics.js';
import {
  arnSchema,
  enabledSchema,
  groupParam,
  groupTagsSchema,
  instanceMaintenancePolicySchema,
  launchTemplateSchema,
  subnetIdsSchema,
  wholeNumberSchema,
} from './group-schemas.js';
import {
  createGroupSettingsService,
  DELETION_PROTECTIONS,
  NOTIFICATION_TYPES,
  SCALING_PROCESSES,
  TERMINATION_POLICIES,
} from './group-settings-service.js';

/** Auto Scaling takes a maximum instance lifetime of one day to one year. */
const MIN_INSTANCE_LIFETIME = 86_400;
const MAX_INSTANCE_LIFETIME = 31_536_000;

/** Any version or alias of a function that chooses the instances to terminate. */
const LAMBDA_FUNCTION_ARN_PATTERN = /^arn:[^:]+:lambda:[^:]+:\d+:function:.+$/;

const terminationPolicySchema = z
  .string()
  .refine(
    (policy) =>
      (TERMINATION_POLICIES as readonly string[]).includes(policy) ||
      LAMBDA_FUNCTION_ARN_PATTERN.test(policy),
    'Expected a termination policy or the ARN of a Lambda function',
  );

/** Only compared with the current policy, so any policy that a group can have is accepted. */
const loadedMaintenancePolicySchema = z.object({
  minHealthyPercentage: z.number(),
  maxHealthyPercentage: z.number(),
});

const settingsSchema = z.object({
  launchTemplate: launchTemplateSchema.optional(),
  addedSubnetIds: subnetIdsSchema.optional(),
  removedSubnetIds: subnetIdsSchema.optional(),
  addedTargetGroupArns: z.array(arnSchema).optional(),
  removedTargetGroupArns: z.array(arnSchema).optional(),
  healthCheckType: z.enum(['EC2', 'ELB']).optional(),
  healthCheckGracePeriod: wholeNumberSchema.optional(),
  defaultCooldown: wholeNumberSchema.optional(),
  defaultInstanceWarmup: wholeNumberSchema.nullable().optional(),
  maxInstanceLifetime: z
    .number()
    .int()
    .min(MIN_INSTANCE_LIFETIME)
    .max(MAX_INSTANCE_LIFETIME)
    .nullable()
    .optional(),
  terminationPolicies: z.array(terminationPolicySchema).min(1).optional(),
  newInstancesProtectedFromScaleIn: z.boolean().optional(),
  capacityRebalance: z.boolean().optional(),
  deletionProtection: z.enum(DELETION_PROTECTIONS).optional(),
  instanceMaintenancePolicy: z
    .object({
      policy: instanceMaintenancePolicySchema.nullable(),
      loaded: loadedMaintenancePolicySchema.nullable(),
    })
    .optional(),
});

const processesSchema = z.array(z.enum(SCALING_PROCESSES)).default([]);
const processChangesSchema = z.object({ suspended: processesSchema, resumed: processesSchema });

export const notificationSchema = z.object({
  topicArn: arnSchema,
  types: z.array(z.enum(NOTIFICATION_TYPES)).min(1, 'Choose at least one event'),
});

const eventTypesSchema = z.array(z.enum(NOTIFICATION_TYPES)).default([]);
const notificationChangesSchema = z.object({
  topicArn: arnSchema,
  addedTypes: eventTypesSchema,
  removedTypes: eventTypesSchema,
});

/** The settings of a group, its tags, suspended processes, notifications and group metrics. */
export function createGroupSettingsRoutes(clients: Ec2Context) {
  const service = createGroupSettingsService(clients);
  return new Hono()
    .get('/options/topics', async (context) =>
      context.json({ topics: await service.listTopicOptions() }),
    )
    .put(
      '/:autoScalingGroupName/settings',
      validate('param', groupParam),
      validate('json', settingsSchema),
      async (context) => {
        await service.updateSettings(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .patch(
      '/:autoScalingGroupName/suspended-processes',
      validate('param', groupParam),
      validate('json', processChangesSchema),
      async (context) => {
        await service.changeSuspendedProcesses(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:autoScalingGroupName/tags',
      validate('param', groupParam),
      validate('json', z.object({ tags: groupTagsSchema })),
      async (context) => {
        await service.setTags(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json').tags,
        );
        return context.body(null, 204);
      },
    )
    .put(
      '/:autoScalingGroupName/group-metrics',
      validate('param', groupParam),
      validate('json', enabledSchema),
      async (context) => {
        await service.setGroupMetrics(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json').enabled,
        );
        return context.body(null, 204);
      },
    )
    .get(
      '/:autoScalingGroupName/metrics',
      validate('param', groupParam),
      validate('query', metricsQuerySchema),
      async (context) =>
        context.json({
          metrics: await getGroupMetrics(
            clients.cloudWatch(),
            context.req.valid('param').autoScalingGroupName,
            toMetricWindow(context.req.valid('query')),
          ),
        }),
    )
    .get('/:autoScalingGroupName/notifications', validate('param', groupParam), async (context) =>
      context.json({
        notifications: await service.listNotifications(
          context.req.valid('param').autoScalingGroupName,
        ),
      }),
    )
    .post(
      '/:autoScalingGroupName/notifications',
      validate('param', groupParam),
      validate('json', notificationSchema),
      async (context) => {
        const notification = context.req.valid('json');
        await service.createNotification(
          context.req.valid('param').autoScalingGroupName,
          notification,
        );
        return context.json({ notification }, 201);
      },
    )
    .patch(
      '/:autoScalingGroupName/notifications',
      validate('param', groupParam),
      validate('json', notificationChangesSchema),
      async (context) => {
        await service.updateNotification(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .delete(
      '/:autoScalingGroupName/notifications',
      validate('param', groupParam),
      // An ARN holds colons and slashes, so it travels in the query
      validate('query', z.object({ topicArn: arnSchema })),
      async (context) => {
        await service.deleteNotification(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('query').topicArn,
        );
        return context.body(null, 204);
      },
    );
}
