import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AmplifyAreaRoutes } from '../amplify-context.js';
import { createGitApp, createManualApp } from './create-service.js';

// AWS's limits for these CreateApp and CreateBranch fields
const MAX_APP_NAME_LENGTH = 255;
const MAX_BRANCH_NAME_LENGTH = 255;
const MAX_REPOSITORY_LENGTH = 1000;
const MAX_BUILD_SPEC_LENGTH = 25_000;
const MAX_ROOT_DIRECTORY_LENGTH = 255;
const MAX_VARIABLE_NAME_LENGTH = 255;
const MAX_VARIABLE_VALUE_LENGTH = 5500;
const MAX_ROLE_ARN_LENGTH = 1000;
const VARIABLE_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const ROLE_ARN_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:role\/\S+$/;
const NO_WHITESPACE_PATTERN = /^\S+$/;

const appNameSchema = z.string().trim().min(1).max(MAX_APP_NAME_LENGTH);
const branchNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_BRANCH_NAME_LENGTH)
  .regex(NO_WHITESPACE_PATTERN, 'A branch name has no spaces');

export const createManualAppSchema = z.object({
  appName: appNameSchema,
  branchName: branchNameSchema,
});

export const createGitAppSchema = z.object({
  appName: appNameSchema,
  repository: z
    .url({ protocol: /^https$/, message: 'Enter an https:// repository URL' })
    .max(MAX_REPOSITORY_LENGTH),
  branchName: branchNameSchema,
  monorepoRoot: z.string().trim().min(1).max(MAX_ROOT_DIRECTORY_LENGTH).optional(),
  buildSpec: z.string().min(1).max(MAX_BUILD_SPEC_LENGTH).optional(),
  environmentVariables: z
    .record(
      z
        .string()
        .max(MAX_VARIABLE_NAME_LENGTH)
        .regex(VARIABLE_NAME_PATTERN, 'A variable name has letters, digits and underscores'),
      z.string().max(MAX_VARIABLE_VALUE_LENGTH),
    )
    .optional(),
  iamServiceRoleArn: z
    .string()
    .max(MAX_ROLE_ARN_LENGTH)
    .regex(ROLE_ARN_PATTERN, 'Enter an IAM role ARN')
    .optional(),
  enableAutoBuild: z.boolean().optional(),
});

/** The Create app wizard: "Deploy without Git" and a Git repository. */
export const createCreateRoutes: AmplifyAreaRoutes = (context) =>
  new Hono()
    .post('/create/manual', validate('json', createManualAppSchema), async (c) =>
      c.json(await createManualApp(context, c.req.valid('json')), 201),
    )
    .post('/create/git', validate('json', createGitAppSchema), async (c) =>
      c.json(await createGitApp(context, c.req.valid('json')), 201),
    );
