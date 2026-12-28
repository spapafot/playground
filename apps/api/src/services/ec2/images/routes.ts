import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { createTagsSchema, instanceIdSchema } from '../volumes/ebs-schemas.js';
import { IMAGE_SCOPES, createImagesService } from './images-service.js';

const IMAGE_ID_PATTERN = /^ami-[0-9a-f]+$/;
// EC2 limits: AMI names of 3-128 characters from this set, descriptions up to 255 characters
const AMI_NAME_PATTERN = /^[A-Za-z0-9 ()[\]./\-'@_]{3,128}$/;
const MAX_DESCRIPTION_LENGTH = 255;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
// The launch permission list of one AMI holds at most this many accounts
const MAX_SHARED_ACCOUNTS = 1000;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

const imageParam = z.object({
  imageId: z.string().regex(IMAGE_ID_PATTERN, 'Expected an AMI ID such as ami-0123abcd'),
});

const scopeQuery = z.object({ scope: z.enum(IMAGE_SCOPES).default('self') });

const nameSchema = z
  .string()
  .regex(
    AMI_NAME_PATTERN,
    "AMI names have 3-128 characters: letters, numbers, spaces and ( ) [ ] . / - ' @ _",
  );
const descriptionSchema = z.string().max(MAX_DESCRIPTION_LENGTH).optional();

const createImageSchema = z.object({
  instanceId: instanceIdSchema,
  name: nameSchema,
  description: descriptionSchema,
  noReboot: z.boolean().default(false),
  tags: createTagsSchema,
});

const copyImageSchema = z.object({
  name: nameSchema,
  description: descriptionSchema,
  copyTags: z.boolean().default(false),
  encrypted: z.boolean().optional(),
  tags: createTagsSchema,
});

const deregisterQuery = z.object({
  deleteSnapshots: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

const launchPermissionsSchema = z.object({
  /** The permissions that the page showed. */
  loaded: z.object({ public: z.boolean(), accountIds: z.array(z.string()) }),
  public: z.boolean(),
  accountIds: z
    .array(z.string().regex(ACCOUNT_ID_PATTERN, 'Expected a 12-digit AWS account ID'))
    .max(MAX_SHARED_ACCOUNTS)
    .refine((accountIds) => new Set(accountIds).size === accountIds.length, {
      message: 'Account IDs must be unique',
    }),
});

const stateSchema = z.object({ enabled: z.boolean() });

const deprecationSchema = z.object({
  /** Null disables the deprecation. */
  deprecateAt: z.iso.datetime().nullable(),
});

/** Mounted at /api/ec2/images. */
export function createImagesRoutes(clients: Ec2Context) {
  const service = createImagesService(clients.ec2);
  return (
    new Hono()
      .get('/', validate('query', scopeQuery), async (context) =>
        context.json({ images: await service.listImages(context.req.valid('query').scope) }),
      )
      .post('/', validate('json', createImageSchema), async (context) =>
        context.json(
          { imageId: await service.createImage(context.req.valid('json')) },
          HTTP_CREATED,
        ),
      )
      .get('/:imageId', validate('param', imageParam), async (context) =>
        context.json({ image: await service.getImage(context.req.valid('param').imageId) }),
      )
      // Answers 200 with the snapshot results, so the page can name a snapshot that stayed
      .delete(
        '/:imageId',
        validate('param', imageParam),
        validate('query', deregisterQuery),
        async (context) =>
          context.json({
            deletedSnapshots: await service.deregisterImage(
              context.req.valid('param').imageId,
              context.req.valid('query').deleteSnapshots,
            ),
          }),
      )
      .post(
        '/:imageId/copy',
        validate('param', imageParam),
        validate('json', copyImageSchema),
        async (context) =>
          context.json(
            {
              imageId: await service.copyImage(
                context.req.valid('param').imageId,
                context.req.valid('json'),
              ),
            },
            HTTP_CREATED,
          ),
      )
      .put(
        '/:imageId/deprecation',
        validate('param', imageParam),
        validate('json', deprecationSchema),
        async (context) => {
          await service.setDeprecationTime(
            context.req.valid('param').imageId,
            context.req.valid('json').deprecateAt,
          );
          return context.body(null, HTTP_NO_CONTENT);
        },
      )
      .put(
        '/:imageId/state',
        validate('param', imageParam),
        validate('json', stateSchema),
        async (context) => {
          await service.setEnabled(
            context.req.valid('param').imageId,
            context.req.valid('json').enabled,
          );
          return context.body(null, HTTP_NO_CONTENT);
        },
      )
      .get('/:imageId/launch-permissions', validate('param', imageParam), async (context) =>
        context.json({
          launchPermissions: await service.getLaunchPermissions(context.req.valid('param').imageId),
        }),
      )
      .put(
        '/:imageId/launch-permissions',
        validate('param', imageParam),
        validate('json', launchPermissionsSchema),
        async (context) => {
          const { loaded, ...permissions } = context.req.valid('json');
          await service.setLaunchPermissions(
            context.req.valid('param').imageId,
            permissions,
            loaded,
          );
          return context.body(null, HTTP_NO_CONTENT);
        },
      )
  );
}
