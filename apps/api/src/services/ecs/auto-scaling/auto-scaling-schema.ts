import { z } from 'zod';

const MAX_CAPACITY = 10_000;
const MAX_POLICY_NAME_LENGTH = 256;
const MAX_TARGET_PERCENT = 100;
const MAX_COOLDOWN_SECONDS = 86_400;
const DEFAULT_COOLDOWN_SECONDS = 300;

/**
 * The metrics a target tracking policy can follow. ALBRequestCountPerTarget is left out: the
 * alarm the emulator makes for it asks for dimensions the metric does not have, so it never gets
 * data and the policy never scales.
 */
export const SCALING_METRICS = [
  'ECSServiceAverageCPUUtilization',
  'ECSServiceAverageMemoryUtilization',
] as const;

const cooldownSchema = z
  .number()
  .int()
  .min(0)
  .max(MAX_COOLDOWN_SECONDS)
  .default(DEFAULT_COOLDOWN_SECONDS);

const scalingPolicySchema = z.object({
  policyName: z.string().min(1).max(MAX_POLICY_NAME_LENGTH),
  metric: z.enum(SCALING_METRICS),
  targetValue: z.number().positive().max(MAX_TARGET_PERCENT),
  scaleOutCooldown: cooldownSchema,
  scaleInCooldown: cooldownSchema,
  disableScaleIn: z.boolean().default(false),
});

function hasUniqueValues(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

/** "Service auto scaling" of Create service and Update service. */
export const autoScalingSchema = z
  .object({
    minCapacity: z.number().int().min(0).max(MAX_CAPACITY),
    maxCapacity: z.number().int().min(0).max(MAX_CAPACITY),
    policies: z.array(scalingPolicySchema).max(SCALING_METRICS.length).default([]),
  })
  .refine((input) => input.minCapacity <= input.maxCapacity, {
    message: 'The maximum number of tasks must be at least the minimum',
    path: ['maxCapacity'],
  })
  .refine((input) => hasUniqueValues(input.policies.map(({ policyName }) => policyName)), {
    message: 'Policy names must be unique',
    path: ['policies'],
  })
  .refine((input) => hasUniqueValues(input.policies.map(({ metric }) => metric)), {
    message: 'A service can have one target tracking policy for each metric',
    path: ['policies'],
  });

export type AutoScalingInput = z.infer<typeof autoScalingSchema>;
export type ScalingPolicyInput = AutoScalingInput['policies'][number];
