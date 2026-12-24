import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  arnSchema,
  enabledSchema,
  groupParam,
  nameSchema,
  wholeNumberSchema,
} from './group-schemas.js';
import {
  ALB_REQUEST_COUNT_PAIR,
  PREDICTIVE_METRIC_TYPES,
  PREDICTIVE_SCALING,
} from './predictive-scaling.js';
import {
  ADJUSTMENT_TYPES,
  ALB_REQUEST_COUNT_METRIC,
  createScalingPoliciesService,
  METRIC_AGGREGATION_TYPES,
  TARGET_TRACKING_METRIC_TYPES,
} from './scaling-policies-service.js';
import { createScheduledActionsService } from './scheduled-actions-service.js';

/** Auto Scaling takes up to 20 step adjustments per policy. */
const MAX_STEP_ADJUSTMENTS = 20;
const MAX_ALARM_NAME_LENGTH = 255;
const MAX_RECURRENCE_LENGTH = 255;
/** The limit of AWS, which the emulator does not check. */
const MAX_SCHEDULING_BUFFER_SECONDS = 3600;
const MAX_CAPACITY_BUFFER_PERCENT = 100;
const TARGET_GROUP_MESSAGE = 'Choose the target group of the Application Load Balancer';

const policyParam = groupParam.extend({ policyName: nameSchema });
const scheduledActionParam = groupParam.extend({ scheduledActionName: nameSchema });

export const targetTrackingSchema = z
  .object({
    policyType: z.literal('TargetTrackingScaling'),
    policyName: nameSchema,
    metricType: z.enum(TARGET_TRACKING_METRIC_TYPES),
    targetValue: z.number().positive(),
    instanceWarmup: wholeNumberSchema.optional(),
    disableScaleIn: z.boolean(),
    targetGroupArn: arnSchema.optional(),
  })
  .refine((policy) => policy.metricType !== ALB_REQUEST_COUNT_METRIC || policy.targetGroupArn, {
    path: ['targetGroupArn'],
    message: TARGET_GROUP_MESSAGE,
  });

const alarmNameSchema = z.string().min(1).max(MAX_ALARM_NAME_LENGTH);
const alarmPolicyShape = {
  policyName: nameSchema,
  alarmName: alarmNameSchema.optional(),
  adjustmentType: z.enum(ADJUSTMENT_TYPES),
  minAdjustmentMagnitude: z.number().int().min(1).optional(),
};

const simplePolicySchema = z.object({
  policyType: z.literal('SimpleScaling'),
  ...alarmPolicyShape,
  scalingAdjustment: z.number().int(),
  cooldown: wholeNumberSchema.optional(),
});

const stepsSchema = z
  .array(
    z.object({
      lowerBound: z.number().optional(),
      upperBound: z.number().optional(),
      adjustment: z.number().int(),
    }),
  )
  .min(1)
  .max(MAX_STEP_ADJUSTMENTS);
const stepPolicySchema = z.object({
  policyType: z.literal('StepScaling'),
  ...alarmPolicyShape,
  metricAggregationType: z.enum(METRIC_AGGREGATION_TYPES),
  steps: stepsSchema,
  instanceWarmup: wholeNumberSchema.optional(),
});

const schedulingBufferSchema = wholeNumberSchema.max(MAX_SCHEDULING_BUFFER_SECONDS);
const capacityBufferSchema = wholeNumberSchema.max(MAX_CAPACITY_BUFFER_PERCENT);
const predictivePolicySchema = z
  .object({
    policyType: z.literal(PREDICTIVE_SCALING),
    policyName: nameSchema,
    metricType: z.enum(PREDICTIVE_METRIC_TYPES),
    targetValue: z.number().positive(),
    scalesFromForecast: z.boolean(),
    schedulingBufferSeconds: schedulingBufferSchema.optional(),
    maxCapacityBuffer: capacityBufferSchema.optional(),
    targetGroupArn: arnSchema.optional(),
  })
  .refine((policy) => policy.metricType !== ALB_REQUEST_COUNT_PAIR || policy.targetGroupArn, {
    path: ['targetGroupArn'],
    message: TARGET_GROUP_MESSAGE,
  });

const scalingPolicySchema = z.discriminatedUnion('policyType', [
  targetTrackingSchema,
  simplePolicySchema,
  stepPolicySchema,
  predictivePolicySchema,
]);

/** What is left out stays; null takes a value away. */
const alarmPolicyChangesShape = {
  alarmName: alarmNameSchema.optional(),
  replacedAlarmName: alarmNameSchema.optional(),
  adjustmentType: z.enum(ADJUSTMENT_TYPES).optional(),
  minAdjustmentMagnitude: z.number().int().min(1).nullable().optional(),
};
const scalingPolicyChangesSchema = z
  .discriminatedUnion('policyType', [
    z.object({
      policyType: z.literal('TargetTrackingScaling'),
      metricType: z.enum(TARGET_TRACKING_METRIC_TYPES).optional(),
      targetGroupArn: arnSchema.optional(),
      targetValue: z.number().positive().optional(),
      disableScaleIn: z.boolean().optional(),
      instanceWarmup: wholeNumberSchema.nullable().optional(),
    }),
    z.object({
      policyType: z.literal('SimpleScaling'),
      ...alarmPolicyChangesShape,
      scalingAdjustment: z.number().int().optional(),
      cooldown: wholeNumberSchema.nullable().optional(),
    }),
    z.object({
      policyType: z.literal('StepScaling'),
      ...alarmPolicyChangesShape,
      steps: stepsSchema.optional(),
      instanceWarmup: wholeNumberSchema.nullable().optional(),
    }),
    z.object({
      policyType: z.literal(PREDICTIVE_SCALING),
      metricType: z.enum(PREDICTIVE_METRIC_TYPES).optional(),
      targetGroupArn: arnSchema.optional(),
      targetValue: z.number().positive().optional(),
      scalesFromForecast: z.boolean().optional(),
      schedulingBufferSeconds: schedulingBufferSchema.nullable().optional(),
      maxCapacityBuffer: capacityBufferSchema.nullable().optional(),
    }),
  ])
  .refine(
    (changes) =>
      !('metricType' in changes) ||
      (changes.metricType !== ALB_REQUEST_COUNT_METRIC &&
        changes.metricType !== ALB_REQUEST_COUNT_PAIR) ||
      changes.targetGroupArn,
    { path: ['targetGroupArn'], message: TARGET_GROUP_MESSAGE },
  );

const executePolicySchema = z.object({
  metricValue: z.number().optional(),
  breachThreshold: z.number().optional(),
  honorCooldown: z.boolean().optional(),
});

const sizeSchema = wholeNumberSchema.optional();
const recurrenceSchema = z.string().min(1).max(MAX_RECURRENCE_LENGTH);
const scheduledActionSchema = z
  .object({
    name: nameSchema,
    minSize: sizeSchema,
    maxSize: sizeSchema,
    desiredCapacity: sizeSchema,
    recurrence: recurrenceSchema.optional(),
    timeZone: z.string().min(1).optional(),
    startTime: z.iso.datetime().optional(),
    endTime: z.iso.datetime().optional(),
  })
  .refine(
    (action) =>
      action.minSize !== undefined ||
      action.maxSize !== undefined ||
      action.desiredCapacity !== undefined,
    { path: ['desiredCapacity'], message: 'Enter at least one of the sizes' },
  )
  .refine((action) => action.recurrence !== undefined || action.startTime !== undefined, {
    path: ['startTime'],
    message: 'An action that runs once needs a start time',
  });

/** null clears a setting; what is left out stays. */
const scheduledActionChangesSchema = z.object({
  minSize: sizeSchema.nullable(),
  maxSize: sizeSchema.nullable(),
  desiredCapacity: sizeSchema.nullable(),
  recurrence: recurrenceSchema.nullable().optional(),
  timeZone: z.string().min(1).optional(),
  startTime: z.iso.datetime().nullable().optional(),
  endTime: z.iso.datetime().nullable().optional(),
});

/** Dynamic and predictive scaling policies and scheduled actions of a group. */
export function createScalingRoutes(clients: Ec2Context) {
  const policies = createScalingPoliciesService(clients);
  const scheduledActions = createScheduledActionsService(clients.autoScaling);
  return new Hono()
    .get('/options/alarms', async (context) =>
      context.json({ alarms: await policies.listAlarmOptions() }),
    )
    .get('/:autoScalingGroupName/policies', validate('param', groupParam), async (context) =>
      context.json({
        policies: await policies.listScalingPolicies(
          context.req.valid('param').autoScalingGroupName,
        ),
      }),
    )
    .post(
      '/:autoScalingGroupName/policies',
      validate('param', groupParam),
      validate('json', scalingPolicySchema),
      async (context) =>
        context.json(
          {
            policy: await policies.createScalingPolicy(
              context.req.valid('param').autoScalingGroupName,
              context.req.valid('json'),
            ),
          },
          201,
        ),
    )
    .patch(
      '/:autoScalingGroupName/policies/:policyName',
      validate('param', policyParam),
      validate('json', scalingPolicyChangesSchema),
      async (context) => {
        const { autoScalingGroupName, policyName } = context.req.valid('param');
        return context.json({
          policy: await policies.updateScalingPolicy(
            autoScalingGroupName,
            policyName,
            context.req.valid('json'),
          ),
        });
      },
    )
    .put(
      '/:autoScalingGroupName/policies/:policyName/enabled',
      validate('param', policyParam),
      validate('json', enabledSchema),
      async (context) => {
        const { autoScalingGroupName, policyName } = context.req.valid('param');
        await policies.setPolicyEnabled(
          autoScalingGroupName,
          policyName,
          context.req.valid('json').enabled,
        );
        return context.body(null, 204);
      },
    )
    .post(
      '/:autoScalingGroupName/policies/:policyName/execute',
      validate('param', policyParam),
      validate('json', executePolicySchema),
      async (context) => {
        const { autoScalingGroupName, policyName } = context.req.valid('param');
        await policies.executePolicy(autoScalingGroupName, policyName, context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .get(
      '/:autoScalingGroupName/policies/:policyName/forecast',
      validate('param', policyParam),
      async (context) => {
        const { autoScalingGroupName, policyName } = context.req.valid('param');
        return context.json({
          forecast: await policies.getForecast(autoScalingGroupName, policyName),
        });
      },
    )
    .delete(
      '/:autoScalingGroupName/policies/:policyName',
      validate('param', policyParam),
      async (context) => {
        const { autoScalingGroupName, policyName } = context.req.valid('param');
        await policies.deleteScalingPolicy(autoScalingGroupName, policyName);
        return context.body(null, 204);
      },
    )
    .get(
      '/:autoScalingGroupName/scheduled-actions',
      validate('param', groupParam),
      async (context) =>
        context.json({
          scheduledActions: await scheduledActions.listScheduledActions(
            context.req.valid('param').autoScalingGroupName,
          ),
        }),
    )
    .post(
      '/:autoScalingGroupName/scheduled-actions',
      validate('param', groupParam),
      validate('json', scheduledActionSchema),
      async (context) => {
        const input = context.req.valid('json');
        await scheduledActions.createScheduledAction(
          context.req.valid('param').autoScalingGroupName,
          input,
        );
        return context.json({ scheduledAction: { name: input.name } }, 201);
      },
    )
    .patch(
      '/:autoScalingGroupName/scheduled-actions/:scheduledActionName',
      validate('param', scheduledActionParam),
      validate('json', scheduledActionChangesSchema),
      async (context) => {
        const { autoScalingGroupName, scheduledActionName } = context.req.valid('param');
        await scheduledActions.updateScheduledAction(
          autoScalingGroupName,
          scheduledActionName,
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    )
    .delete(
      '/:autoScalingGroupName/scheduled-actions/:scheduledActionName',
      validate('param', scheduledActionParam),
      async (context) => {
        const { autoScalingGroupName, scheduledActionName } = context.req.valid('param');
        await scheduledActions.deleteScheduledAction(autoScalingGroupName, scheduledActionName);
        return context.body(null, 204);
      },
    );
}
