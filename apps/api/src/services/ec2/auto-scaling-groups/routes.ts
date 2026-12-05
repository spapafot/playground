import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  ALB_REQUEST_COUNT_METRIC,
  type AutoScalingGroupsServiceOptions,
  createAutoScalingGroupsService,
  TARGET_TRACKING_METRIC_TYPES,
} from './auto-scaling-groups-service.js';

// Auto Scaling limits: names up to 255 characters, 50 tags (keys 128, values 256 characters)
const MAX_NAME_LENGTH = 255;
const MAX_TAG_COUNT = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const LAUNCH_TEMPLATE_ID_PATTERN = /^lt-[0-9a-f]+$/;
const SUBNET_ID_PATTERN = /^subnet-[0-9a-f]+$/;
/** $Default, $Latest or a version number. */
const LAUNCH_TEMPLATE_VERSION_PATTERN = /^(\$Default|\$Latest|[1-9][0-9]*)$/;

const groupNameSchema = z.string().min(1).max(MAX_NAME_LENGTH);
const groupParam = z.object({ autoScalingGroupName: groupNameSchema });
const launchTemplateIdSchema = z
  .string()
  .regex(LAUNCH_TEMPLATE_ID_PATTERN, 'Expected a launch template ID such as lt-0123abcd');
const launchTemplateParam = z.object({ launchTemplateId: launchTemplateIdSchema });
const arnSchema = z.string().startsWith('arn:', 'Expected an ARN');
const capacitySchema = z.number().int().min(0);

interface GroupSize {
  minSize: number;
  maxSize: number;
  desiredCapacity: number;
}

function checkGroupSize(size: GroupSize, context: z.RefinementCtx): void {
  if (size.minSize > size.desiredCapacity) {
    context.addIssue({
      code: 'custom',
      path: ['minSize'],
      message: 'Min desired capacity must be equal or less than desired capacity',
    });
  }
  if (size.maxSize < size.desiredCapacity) {
    context.addIssue({
      code: 'custom',
      path: ['maxSize'],
      message: 'Max desired capacity must be equal or greater than desired capacity',
    });
  }
}

const groupSizeShape = {
  minSize: capacitySchema,
  maxSize: capacitySchema,
  desiredCapacity: capacitySchema,
};
const groupSizeSchema = z.object(groupSizeShape).superRefine(checkGroupSize);

const targetTrackingSchema = z
  .object({
    policyName: z.string().min(1).max(MAX_NAME_LENGTH),
    metricType: z.enum(TARGET_TRACKING_METRIC_TYPES),
    targetValue: z.number().positive(),
    instanceWarmup: z.number().int().min(0).optional(),
    disableScaleIn: z.boolean(),
    targetGroupArn: arnSchema.optional(),
  })
  .refine((policy) => policy.metricType !== ALB_REQUEST_COUNT_METRIC || policy.targetGroupArn, {
    path: ['targetGroupArn'],
    message: 'Choose the target group of the Application Load Balancer',
  });

const tagSchema = z.object({
  key: z.string().min(1).max(MAX_TAG_KEY_LENGTH),
  value: z.string().max(MAX_TAG_VALUE_LENGTH),
  propagateAtLaunch: z.boolean(),
});

const createGroupSchema = z
  .object({
    name: groupNameSchema,
    launchTemplateId: launchTemplateIdSchema,
    launchTemplateVersion: z
      .string()
      .regex(LAUNCH_TEMPLATE_VERSION_PATTERN, 'Expected $Default, $Latest or a version number'),
    subnetIds: z
      .array(z.string().regex(SUBNET_ID_PATTERN, 'Expected a subnet ID'))
      .min(1, 'Choose at least one subnet'),
    targetGroupArns: z.array(arnSchema),
    healthCheckType: z.enum(['EC2', 'ELB']),
    healthCheckGracePeriod: z.number().int().min(0),
    ...groupSizeShape,
    tags: z.array(tagSchema).max(MAX_TAG_COUNT),
    scalingPolicy: targetTrackingSchema.optional(),
  })
  .superRefine(checkGroupSize);

/**
 * Auto Scaling groups with their activities and scaling policies, plus the launch template and
 * target group lookups of the create wizard. The lookups sit under /options so that no group
 * name can shadow them.
 */
export function createAutoScalingGroupsRoutes(
  clients: Ec2Context,
  options?: AutoScalingGroupsServiceOptions,
) {
  const service = createAutoScalingGroupsService(clients, options);
  return new Hono()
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
    .get('/:autoScalingGroupName/policies', validate('param', groupParam), async (context) =>
      context.json({
        policies: await service.listScalingPolicies(
          context.req.valid('param').autoScalingGroupName,
        ),
      }),
    )
    .post(
      '/:autoScalingGroupName/policies',
      validate('param', groupParam),
      validate('json', targetTrackingSchema),
      async (context) =>
        context.json(
          {
            policy: await service.createScalingPolicy(
              context.req.valid('param').autoScalingGroupName,
              context.req.valid('json'),
            ),
          },
          201,
        ),
    );
}
