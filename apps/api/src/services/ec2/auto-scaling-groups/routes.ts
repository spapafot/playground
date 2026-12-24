import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  type AutoScalingGroupsServiceOptions,
  type GroupSizeChanges,
  createAutoScalingGroupsService,
} from './auto-scaling-groups-service.js';
import {
  arnSchema,
  groupParam,
  groupTagsSchema,
  instanceMaintenancePolicySchema,
  launchTemplateIdSchema,
  launchTemplateVersionSchema,
  nameSchema,
  subnetIdsSchema,
  wholeNumberSchema,
} from './group-schemas.js';
import { withPlainInputError } from './group-lookup.js';
import { createGroupInstancesRoutes } from './instance-routes.js';
import { createScalingRoutes, targetTrackingSchema } from './scaling-routes.js';
import { createGroupSettingsRoutes, notificationSchema } from './settings-routes.js';

const launchTemplateParam = z.object({ launchTemplateId: launchTemplateIdSchema });

/** The sizes that a request leaves out stay, so Auto Scaling checks the others against them. */
function checkGroupSize(size: GroupSizeChanges, context: z.RefinementCtx): void {
  const { minSize, maxSize, desiredCapacity } = size;
  if (desiredCapacity === undefined) return;
  if (minSize !== undefined && minSize > desiredCapacity) {
    context.addIssue({
      code: 'custom',
      path: ['minSize'],
      message: 'Min desired capacity must be equal or less than desired capacity',
    });
  }
  if (maxSize !== undefined && maxSize < desiredCapacity) {
    context.addIssue({
      code: 'custom',
      path: ['maxSize'],
      message: 'Max desired capacity must be equal or greater than desired capacity',
    });
  }
}

const groupSizeShape = {
  minSize: wholeNumberSchema,
  maxSize: wholeNumberSchema,
  desiredCapacity: wholeNumberSchema,
};
const groupSizeSchema = z.object(groupSizeShape).partial().superRefine(checkGroupSize);

const createGroupSchema = z
  .object({
    name: nameSchema,
    launchTemplateId: launchTemplateIdSchema,
    launchTemplateVersion: launchTemplateVersionSchema,
    subnetIds: subnetIdsSchema,
    targetGroupArns: z.array(arnSchema),
    healthCheckType: z.enum(['EC2', 'ELB']),
    healthCheckGracePeriod: wholeNumberSchema,
    ...groupSizeShape,
    tags: groupTagsSchema,
    instanceMaintenancePolicy: instanceMaintenancePolicySchema.optional(),
    scalingPolicy: targetTrackingSchema.optional(),
    notifications: z.array(notificationSchema).optional(),
  })
  .superRefine(checkGroupSize);

/**
 * Auto Scaling groups with their activities, plus the launch template and target group lookups
 * of the create wizard. The lookups sit under /options so that no group name can shadow them.
 * The settings, scaling and instance routes of a group have files of their own.
 */
export function createAutoScalingGroupsRoutes(
  clients: Ec2Context,
  options?: AutoScalingGroupsServiceOptions,
) {
  const service = createAutoScalingGroupsService(clients, options);
  return new Hono()
    .onError((error) => {
      throw withPlainInputError(error);
    })
    .get('/', async (context) =>
      context.json({ autoScalingGroups: await service.listAutoScalingGroups() }),
    )
    .post('/', validate('json', createGroupSchema), async (context) =>
      context.json(
        { autoScalingGroup: await service.createAutoScalingGroup(context.req.valid('json')) },
        201,
      ),
    )
    .get('/options/launch-templates', async (context) =>
      context.json({ launchTemplates: await service.listLaunchTemplateOptions() }),
    )
    .get(
      '/options/launch-templates/:launchTemplateId/versions',
      validate('param', launchTemplateParam),
      async (context) =>
        context.json({
          versions: await service.listLaunchTemplateVersions(
            context.req.valid('param').launchTemplateId,
          ),
        }),
    )
    .get('/options/target-groups', async (context) =>
      context.json({ targetGroups: await service.listTargetGroupOptions() }),
    )
    .get('/:autoScalingGroupName', validate('param', groupParam), async (context) =>
      context.json({
        autoScalingGroup: await service.getAutoScalingGroup(
          context.req.valid('param').autoScalingGroupName,
        ),
      }),
    )
    .patch(
      '/:autoScalingGroupName',
      validate('param', groupParam),
      validate('json', groupSizeSchema),
      async (context) => {
        await service.updateGroupSize(
          context.req.valid('param').autoScalingGroupName,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .delete('/:autoScalingGroupName', validate('param', groupParam), async (context) => {
      await service.deleteAutoScalingGroup(context.req.valid('param').autoScalingGroupName);
      return context.body(null, 204);
    })
    .get('/:autoScalingGroupName/activities', validate('param', groupParam), async (context) =>
      context.json({
        activities: await service.listScalingActivities(
          context.req.valid('param').autoScalingGroupName,
        ),
      }),
    )
    .route('/', createGroupSettingsRoutes(clients))
    .route('/', createScalingRoutes(clients))
    .route('/', createGroupInstancesRoutes(clients));
}
