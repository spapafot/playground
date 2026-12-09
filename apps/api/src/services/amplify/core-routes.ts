import { Stage } from '@aws-sdk/client-amplify';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import type { AmplifyAreaRoutes } from './amplify-context.js';
import {
  createApp,
  createBranch,
  deleteBranch,
  getApp,
  getBranch,
  listApps,
  listBranches,
} from './amplify-service.js';
import { deleteAppWithResources } from './delete-app.js';

const MAX_BRANCH_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 1000;
const MAX_APP_NAME_LENGTH = 255;

export const createAppSchema = z.object({
  name: z.string().trim().min(1).max(MAX_APP_NAME_LENGTH),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
});

export const createBranchSchema = z.object({
  branchName: z.string().trim().min(1).max(MAX_BRANCH_NAME_LENGTH),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  stage: z.enum(Stage).optional(),
  framework: z.string().max(MAX_BRANCH_NAME_LENGTH).optional(),
  enableAutoBuild: z.boolean().optional(),
});

/**
 * The apps and branches every Amplify page reads. Builders add their own routes in their
 * area folders; these stay shared.
 */
export const createCoreRoutes: AmplifyAreaRoutes = (context) =>
  new Hono()
    .get('/apps', async (c) => c.json({ apps: await listApps(context) }))
    .post('/apps', validate('json', createAppSchema), async (c) =>
      c.json({ app: await createApp(context, c.req.valid('json')) }, 201),
    )
    .get('/apps/:appId', async (c) => c.json({ app: await getApp(context, c.req.param('appId')) }))
    .delete('/apps/:appId', async (c) => {
      await deleteAppWithResources(context, c.req.param('appId'));
      return c.body(null, 204);
    })
    .get('/apps/:appId/branches', async (c) =>
      c.json({ branches: await listBranches(context, c.req.param('appId')) }),
    )
    .post('/apps/:appId/branches', validate('json', createBranchSchema), async (c) =>
      c.json(
        { branch: await createBranch(context, c.req.param('appId'), c.req.valid('json')) },
        201,
      ),
    )
    .get('/apps/:appId/branches/:branch', async (c) =>
      c.json({
        branch: await getBranch(context, c.req.param('appId'), c.req.param('branch')),
      }),
    )
    .delete('/apps/:appId/branches/:branch', async (c) => {
      await deleteBranch(context, c.req.param('appId'), c.req.param('branch'));
      return c.body(null, 204);
    });
