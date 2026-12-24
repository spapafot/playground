import { z } from 'zod';

// Auto Scaling limits: names up to 255 characters, 50 tags (keys 128, values 256 characters)
export const MAX_NAME_LENGTH = 255;
const MAX_TAG_COUNT = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const LAUNCH_TEMPLATE_ID_PATTERN = /^lt-[0-9a-f]+$/;
const SUBNET_ID_PATTERN = /^subnet-[0-9a-f]+$/;
/** $Default, $Latest or a version number. */
const LAUNCH_TEMPLATE_VERSION_PATTERN = /^(\$Default|\$Latest|[1-9][0-9]*)$/;

export const nameSchema = z.string().min(1).max(MAX_NAME_LENGTH);
export const groupParam = z.object({ autoScalingGroupName: nameSchema });
export const wholeNumberSchema = z.number().int().min(0);
export const arnSchema = z.string().startsWith('arn:', 'Expected an ARN');
export const enabledSchema = z.object({ enabled: z.boolean() });

export const launchTemplateIdSchema = z
  .string()
  .regex(LAUNCH_TEMPLATE_ID_PATTERN, 'Expected a launch template ID such as lt-0123abcd');
export const launchTemplateVersionSchema = z
  .string()
  .regex(LAUNCH_TEMPLATE_VERSION_PATTERN, 'Expected $Default, $Latest or a version number');
export const launchTemplateSchema = z.object({
  launchTemplateId: launchTemplateIdSchema,
  version: launchTemplateVersionSchema,
});

export const subnetIdsSchema = z
  .array(z.string().regex(SUBNET_ID_PATTERN, 'Expected a subnet ID'))
  .min(1, 'Choose at least one subnet');

/** The most that a group may shrink or grow by together while it replaces instances. */
const MAX_HEALTHY_PERCENTAGE_RANGE = 100;

// Checked here because the emulator also stores a maximum below 100
export const instanceMaintenancePolicySchema = z
  .object({
    minHealthyPercentage: z.number().int().min(0).max(100),
    maxHealthyPercentage: z.number().int().min(100).max(200),
  })
  .refine(
    ({ minHealthyPercentage, maxHealthyPercentage }) =>
      maxHealthyPercentage - minHealthyPercentage <= MAX_HEALTHY_PERCENTAGE_RANGE,
    {
      path: ['maxHealthyPercentage'],
      message: 'The percentages must not be more than 100 apart',
    },
  );

export const groupTagsSchema = z
  .array(
    z.object({
      key: z.string().min(1).max(MAX_TAG_KEY_LENGTH),
      value: z.string().max(MAX_TAG_VALUE_LENGTH),
      propagateAtLaunch: z.boolean(),
    }),
  )
  .max(MAX_TAG_COUNT);
