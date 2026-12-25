import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { roleArnSchema, roleChoiceSchema } from '../execution-role/new-role.js';
import type { LambdaContext } from '../lambda-context.js';
import { tagsSchema } from '../lambda-common.js';
import {
  createImage,
  deleteImage,
  deleteImageVersion,
  getImage,
  getImageVersion,
  listBaseImages,
  listImages,
  setImageVersionStatus,
  updateImage,
} from './microvm-images-service.js';
import {
  changeMicrovmState,
  createAuthToken,
  createShellAuthToken,
  getMicrovm,
  listMicrovms,
  runMicrovm,
} from './microvms-service.js';

const NAME_PATTERN = /^[a-zA-Z0-9-_]{1,64}$/;
const ENVIRONMENT_KEY_PATTERN = /^[a-zA-Z]\w*$/;
const S3_ZIP_URI_PATTERN = /^s3:\/\/[^/]+\/.+$/;
const MAX_DESCRIPTION_LENGTH = 256;
const MAX_MEMORY_MIB = 32_768;
/** MicroVMs live at most eight hours. */
const MAX_DURATION_SECONDS = 28_800;
const MAX_TOKEN_MINUTES = 60;
const MAX_PORT = 65_535;

const connectorArnSchema = z.string().startsWith('arn:');
const imageSettingsSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  baseImageArn: z.string().startsWith('arn:'),
  baseImageVersion: z.string().min(1).optional(),
  codeUri: z.string().regex(S3_ZIP_URI_PATTERN, 'Enter an S3 URI such as s3://bucket/code.zip'),
  environment: z
    .record(z.string().regex(ENVIRONMENT_KEY_PATTERN, 'Keys start with a letter'), z.string())
    .default({}),
  networkConnectorArn: connectorArnSchema.optional(),
  minimumMemoryInMiB: z.number().int().min(1).max(MAX_MEMORY_MIB).optional(),
  allOsCapabilities: z.boolean().default(false),
  kmsKeyArn: z.string().min(1).optional(),
});
const createImageSchema = imageSettingsSchema.extend({
  name: z.string().regex(NAME_PATTERN, 'Names use letters, numbers, hyphens and underscores'),
  buildRole: roleChoiceSchema,
  tags: tagsSchema.default({}),
});
const updateImageSchema = imageSettingsSchema.extend({
  buildRoleArn: roleArnSchema,
  /** The latest version when the form opened, whose settings it started from. */
  loaded: z.object({ latestVersion: z.string().min(1) }).optional(),
});
const versionStatusSchema = z.object({ status: z.enum(['ACTIVE', 'INACTIVE']) });
const runSchema = z.object({
  imageName: z.string().regex(NAME_PATTERN),
  imageVersion: z.string().min(1).optional(),
  executionRoleArn: roleArnSchema.optional(),
  maximumDurationInSeconds: z.number().int().min(1).max(MAX_DURATION_SECONDS).optional(),
  idlePolicy: z
    .object({
      maxIdleDurationSeconds: z.number().int().min(1),
      suspendedDurationSeconds: z.number().int().min(1),
      autoResumeEnabled: z.boolean(),
    })
    .optional(),
  shellAccess: z.boolean().default(false),
  networkConnectorArn: connectorArnSchema.optional(),
});
const listMicrovmsSchema = z.object({ image: z.string().regex(NAME_PATTERN).optional() });
const tokenSchema = z.object({
  expirationInMinutes: z.number().int().min(1).max(MAX_TOKEN_MINUTES),
  port: z.number().int().min(1).max(MAX_PORT).optional(),
});
const shellTokenSchema = tokenSchema.pick({ expirationInMinutes: true });
const actionSchema = z.object({ action: z.enum(['suspend', 'resume', 'terminate']) });

/** MicroVM images and the MicroVMs that run them (/microvm-images, /microvms). */
export function createMicrovmsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();
  const image = '/microvm-images/:image';
  const version = `${image}/versions/:version`;

  routes.get('/microvm-base-images', async (c) =>
    c.json({ baseImages: await listBaseImages(context) }),
  );
  routes.get('/microvm-images', async (c) => c.json({ images: await listImages(context) }));
  routes.post('/microvm-images', validate('json', createImageSchema), async (c) =>
    c.json({ image: await createImage(context, c.req.valid('json')) }, 201),
  );
  routes.get(image, async (c) => c.json({ image: await getImage(context, c.req.param('image')) }));
  routes.put(image, validate('json', updateImageSchema), async (c) => {
    await updateImage(context, c.req.param('image'), c.req.valid('json'));
    return c.body(null, 204);
  });
  routes.delete(image, async (c) => {
    await deleteImage(context, c.req.param('image'));
    return c.body(null, 204);
  });

  routes.get(version, async (c) =>
    c.json({
      version: await getImageVersion(context, c.req.param('image'), c.req.param('version')),
    }),
  );
  routes.put(version, validate('json', versionStatusSchema), async (c) => {
    const { status } = c.req.valid('json');
    await setImageVersionStatus(context, c.req.param('image'), c.req.param('version'), status);
    return c.body(null, 204);
  });
  routes.delete(version, async (c) => {
    await deleteImageVersion(context, c.req.param('image'), c.req.param('version'));
    return c.body(null, 204);
  });

  routes.get('/microvms', validate('query', listMicrovmsSchema), async (c) =>
    c.json({ microvms: await listMicrovms(context, c.req.valid('query').image) }),
  );
  routes.post('/microvms', validate('json', runSchema), async (c) =>
    c.json({ microvm: await runMicrovm(context, c.req.valid('json')) }, 201),
  );
  routes.get('/microvms/:id', async (c) =>
    c.json({ microvm: await getMicrovm(context, c.req.param('id')) }),
  );
  routes.post('/microvms/:id/state', validate('json', actionSchema), async (c) => {
    await changeMicrovmState(context, c.req.param('id'), c.req.valid('json').action);
    return c.body(null, 204);
  });
  routes.post('/microvms/:id/auth-tokens', validate('json', tokenSchema), async (c) => {
    const { expirationInMinutes, port } = c.req.valid('json');
    const headers = await createAuthToken(context, c.req.param('id'), expirationInMinutes, port);
    return c.json({ headers }, 201);
  });
  routes.post('/microvms/:id/shell-tokens', validate('json', shellTokenSchema), async (c) => {
    const { expirationInMinutes } = c.req.valid('json');
    const headers = await createShellAuthToken(context, c.req.param('id'), expirationInMinutes);
    return c.json({ headers }, 201);
  });

  return routes;
}
