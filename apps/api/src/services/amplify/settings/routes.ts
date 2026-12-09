import { Stage } from '@aws-sdk/client-amplify';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AmplifyAreaRoutes } from '../amplify-context.js';
import { appParamsSchema, branchParamsSchema } from '../hosting/route-params.js';
import { updateBranchSettings, updateGeneralSettings } from './settings-service.js';

// AWS's limits for these UpdateApp and UpdateBranch fields
const MAX_APP_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_REPOSITORY_LENGTH = 1000;
const MAX_ROLE_ARN_LENGTH = 1000;
const MAX_FRAMEWORK_LENGTH = 255;
const ROLE_ARN_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:role\/\S+$/;
// The display name is the site's host label (hosted-sites.ts), so it follows DNS label rules
const DISPLAY_NAME_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

function hasAnyField(input: Record<string, unknown>): boolean {
  return Object.values(input).some((value) => value !== undefined);
}

export const generalSettingsSchema = z
  .object({
    name: z.string().trim().min(1).max(MAX_APP_NAME_LENGTH).optional(),
    description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
    iamServiceRoleArn: z
      .union([
        z.literal(''),
        z
          .string()
          .max(MAX_ROLE_ARN_LENGTH)
          .regex(ROLE_ARN_PATTERN, 'Choose an IAM role ARN, such as arn:aws:iam::<account>:role/x'),
      ])
      .nullable()
      .optional(),
    repository: z
      .url({ protocol: /^https$/, message: 'Enter an https:// repository URL' })
      .max(MAX_REPOSITORY_LENGTH)
      .optional(),
  })
  .refine(hasAnyField, 'Change at least one setting');

export const branchSettingsSchema = z
  .object({
    description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
    stage: z.enum(Stage).optional(),
    framework: z.string().max(MAX_FRAMEWORK_LENGTH).optional(),
    enableAutoBuild: z.boolean().optional(),
    enableSkewProtection: z.boolean().optional(),
    enablePerformanceMode: z.boolean().optional(),
    displayName: z
      .string()
      .trim()
      .regex(DISPLAY_NAME_PATTERN, 'Use letters, digits and hyphens, up to 63 characters')
      .optional(),
  })
  .refine(hasAnyField, 'Change at least one setting');

/** App settings: General settings (with the service role and repository) and Branch settings. */
export const createSettingsRoutes: AmplifyAreaRoutes = (context) =>
  new Hono()
    .patch(
      '/apps/:appId',
      validate('param', appParamsSchema),
      validate('json', generalSettingsSchema),
      async (c) =>
        c.json({
          app: await updateGeneralSettings(
            context,
            c.req.valid('param').appId,
            c.req.valid('json'),
          ),
        }),
    )
    .patch(
      '/apps/:appId/branches/:branch',
      validate('param', branchParamsSchema),
      validate('json', branchSettingsSchema),
      async (c) => {
        const { appId, branch } = c.req.valid('param');
        return c.json({
          branch: await updateBranchSettings(context, appId, branch, c.req.valid('json')),
        });
      },
    );
