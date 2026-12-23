import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../shared/metrics-query.js';
import { spoolToTemporaryFile } from '../shared/temporary-file.js';
import type { EcrService } from './ecr-service.js';
import { loadedPolicySchema, policyTextSchema } from './policy-text.js';
import {
  MAX_KMS_KEY_LENGTH,
  MAX_REPOSITORY_POLICY_LENGTH,
  tagMutabilityFields,
} from './repository-schema.js';

const MIN_REPOSITORY_NAME_LENGTH = 2;
const MAX_REPOSITORY_NAME_LENGTH = 256;
// AWS's pattern: lowercase path components separated by "/", each joined by ".", "_", "__" or "-"
const REPOSITORY_NAME_PATTERN =
  /^[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*)*$/;
const IMAGE_TAG_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;
const DIGEST_PATTERN = /^sha256:[a-f0-9]{64}$/;
const MAX_IMAGES_PER_DELETE = 100;
const HTTP_UNSUPPORTED_MEDIA_TYPE = 415;
// Not a CORS-safelisted type, so a web page on another origin cannot send it without a preflight,
// which the API never answers: only curl and Playground's own pages can import
const ARCHIVE_CONTENT_TYPES = new Set(['application/x-tar', 'application/octet-stream']);

const createRepositorySchema = z
  .object({
    name: z
      .string()
      .min(MIN_REPOSITORY_NAME_LENGTH)
      .max(MAX_REPOSITORY_NAME_LENGTH)
      .regex(REPOSITORY_NAME_PATTERN, 'Use lowercase letters, numbers, and ._-/ between them'),
    ...tagMutabilityFields,
    encryptionType: z.enum(['AES256', 'KMS']).default('AES256'),
    kmsKey: z.string().min(1).max(MAX_KMS_KEY_LENGTH).optional(),
    scanOnPush: z.boolean().default(false),
  })
  .refine((input) => input.kmsKey === undefined || input.encryptionType === 'KMS', {
    path: ['kmsKey'],
    message: 'A key needs the encryption type KMS',
  });

const updateRepositorySchema = z.object({
  ...tagMutabilityFields,
  scanOnPush: z.boolean().optional(),
});

const deleteImagesSchema = z.object({
  digests: z
    .array(z.string().regex(DIGEST_PATTERN, 'Expected a sha256 digest'))
    .min(1)
    .max(MAX_IMAGES_PER_DELETE),
});

const importQuerySchema = z.object({
  tag: z.string().regex(IMAGE_TAG_PATTERN, 'Not a valid image tag').optional(),
});

const policySchema = z.object({
  policy: policyTextSchema(MAX_REPOSITORY_POLICY_LENGTH),
  loaded: loadedPolicySchema,
});
const policyDeletionSchema = z.object({ loaded: loadedPolicySchema });

const tagsSchema = z.object({ tags: z.record(z.string().min(1), z.string()) });

function mediaTypeOf(contentType: string | undefined): string {
  return (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
}

export function createEcrRoutes(service: EcrService) {
  return new Hono()
    .get('/registry', (context) => context.json({ registry: service.getRegistry() }))
    .get('/repositories', async (context) =>
      context.json({ repositories: await service.listRepositories() }),
    )
    .post('/repositories', validate('json', createRepositorySchema), async (context) => {
      const repository = await service.createRepository(context.req.valid('json'));
      return context.json({ repository }, 201);
    })
    .get('/repositories/:name', async (context) =>
      context.json({ repository: await service.getRepository(context.req.param('name')) }),
    )
    .patch('/repositories/:name', validate('json', updateRepositorySchema), async (context) => {
      await service.updateRepository(context.req.param('name'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .delete('/repositories/:name', async (context) => {
      await service.deleteRepository(context.req.param('name'));
      return context.body(null, 204);
    })
    .get('/repositories/:name/images', async (context) =>
      context.json({ images: await service.listImages(context.req.param('name')) }),
    )
    .post(
      '/repositories/:name/images/batch-delete',
      validate('json', deleteImagesSchema),
      async (context) =>
        context.json(
          await service.deleteImages(context.req.param('name'), context.req.valid('json').digests),
        ),
    )
    .post(
      '/repositories/:name/images/import',
      validate('query', importQuerySchema),
      async (context) => {
        const mediaType = mediaTypeOf(context.req.header('content-type'));
        if (!ARCHIVE_CONTENT_TYPES.has(mediaType)) {
          return context.json(
            {
              error: {
                code: 'UNSUPPORTED_MEDIA_TYPE',
                message: 'Send the docker save archive with "Content-Type: application/x-tar".',
              },
            },
            HTTP_UNSUPPORTED_MEDIA_TYPE,
          );
        }
        const body = context.req.raw.body;
        if (!body) {
          return context.json(
            { error: { code: 'VALIDATION_ERROR', message: 'body: Send a docker save archive.' } },
            400,
          );
        }
        const repositoryName = context.req.param('name');
        // Fail before the upload is spooled when the repository does not exist
        await service.getRepository(repositoryName);
        const { archivePath, cleanUp } = await spoolToTemporaryFile(body, {
          directoryPrefix: 'playground-ecr-',
          fileName: 'image.tar',
        });
        try {
          const { image, created } = await service.importImage(
            repositoryName,
            context.req.valid('query').tag,
            archivePath,
          );
          return context.json({ image }, created ? 201 : 200);
        } finally {
          await cleanUp();
        }
      },
    )
    .get('/repositories/:name/images/:digest', async (context) =>
      context.json({
        image: await service.getImage(context.req.param('name'), context.req.param('digest')),
      }),
    )
    .get('/repositories/:name/policy', async (context) =>
      context.json({ policy: await service.getPolicy(context.req.param('name')) }),
    )
    .put('/repositories/:name/policy', validate('json', policySchema), async (context) => {
      const { policy, loaded } = context.req.valid('json');
      await service.setPolicy(context.req.param('name'), policy, loaded);
      return context.body(null, 204);
    })
    .delete(
      '/repositories/:name/policy',
      validate('json', policyDeletionSchema),
      async (context) => {
        await service.deletePolicy(context.req.param('name'), context.req.valid('json').loaded);
        return context.body(null, 204);
      },
    )
    .get('/repositories/:name/tags', async (context) =>
      context.json({ tags: await service.getTags(context.req.param('name')) }),
    )
    .put('/repositories/:name/tags', validate('json', tagsSchema), async (context) => {
      await service.setTags(context.req.param('name'), context.req.valid('json').tags);
      return context.body(null, 204);
    })
    .get(
      '/repositories/:name/pull-counts',
      validate('query', metricsQuerySchema),
      async (context) => {
        return context.json({
          metrics: await service.getPullCounts(
            context.req.param('name'),
            toMetricWindow(context.req.valid('query')),
          ),
        });
      },
    );
}
