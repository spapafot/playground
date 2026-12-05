import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import type { EcrService } from './ecr-service.js';

const MIN_REPOSITORY_NAME_LENGTH = 2;
const MAX_REPOSITORY_NAME_LENGTH = 256;
// AWS's pattern: lowercase path components separated by "/", each joined by ".", "_", "__" or "-"
const REPOSITORY_NAME_PATTERN =
  /^[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*)*$/;
const MAX_EXCLUSION_FILTERS = 5;
const MAX_EXCLUSION_FILTER_LENGTH = 128;
const MAX_FILTER_WILDCARDS = 2;
const EXCLUSION_FILTER_PATTERN = /^[A-Za-z0-9._*-]+$/;
const IMAGE_TAG_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;
const DIGEST_PATTERN = /^sha256:[a-f0-9]{64}$/;
const MAX_IMAGES_PER_DELETE = 100;
const MAX_POLICY_LENGTH = 10240;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const MAX_POINTS_PER_METRIC = 1440;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const HTTP_UNSUPPORTED_MEDIA_TYPE = 415;
// Not a CORS-safelisted type, so a web page on another origin cannot send it without a preflight,
// which the API never answers: only curl and Playground's own pages can import
const ARCHIVE_CONTENT_TYPES = new Set(['application/x-tar', 'application/octet-stream']);

const exclusionFilter = z
  .string()
  .min(1)
  .max(MAX_EXCLUSION_FILTER_LENGTH)
  .regex(EXCLUSION_FILTER_PATTERN, 'Filters use letters, numbers and ._*-')
  .refine((filter) => (filter.match(/\*/g) ?? []).length <= MAX_FILTER_WILDCARDS, {
    message: `A filter has at most ${MAX_FILTER_WILDCARDS} wildcards`,
  });

const tagMutabilityFields = {
  tagMutability: z.enum(['MUTABLE', 'IMMUTABLE']),
  exclusionFilters: z.array(exclusionFilter).max(MAX_EXCLUSION_FILTERS).default([]),
};

const createRepositorySchema = z.object({
  name: z
    .string()
    .min(MIN_REPOSITORY_NAME_LENGTH)
    .max(MAX_REPOSITORY_NAME_LENGTH)
    .regex(REPOSITORY_NAME_PATTERN, 'Use lowercase letters, numbers, and ._-/ between them'),
  ...tagMutabilityFields,
  encryptionType: z.enum(['AES256', 'KMS']).default('AES256'),
});

const updateRepositorySchema = z.object(tagMutabilityFields);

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
  policy: z
    .string()
    .min(1)
    .max(MAX_POLICY_LENGTH)
    .refine(isJsonObject, { message: 'The policy must be a JSON object' }),
});

const tagsSchema = z.object({ tags: z.record(z.string().min(1), z.string()) });

const wholeNumberText = z
  .string()
  .regex(WHOLE_NUMBER_PATTERN, 'Expected a whole number')
  .transform(Number);

const metricsQuerySchema = z
  .object({
    startTime: wholeNumberText,
    endTime: wholeNumberText,
    period: wholeNumberText.pipe(z.number().min(SECONDS_PER_MINUTE).multipleOf(SECONDS_PER_MINUTE)),
  })
  .refine((query) => query.endTime > query.startTime, {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  })
  .refine(
    (query) =>
      (query.endTime - query.startTime) / (query.period * MS_PER_SECOND) <= MAX_POINTS_PER_METRIC,
    { message: 'Choose a longer period for this time range', path: ['period'] },
  );

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

function mediaTypeOf(contentType: string | undefined): string {
  return (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
}

/** Writes a request body to a private temporary file, for the archive reader's random access. */
async function spoolToTemporaryFile(
  body: ReadableStream<Uint8Array>,
): Promise<{ archivePath: string; cleanUp: () => Promise<void> }> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'playground-ecr-'));
  const cleanUp = () => rm(directory, { recursive: true, force: true });
  const archivePath = path.join(directory, 'image.tar');
  try {
    await pipeline(
      Readable.fromWeb(body as NodeReadableStream<Uint8Array>),
      createWriteStream(archivePath),
    );
  } catch (error) {
    await cleanUp();
    throw error;
  }
  return { archivePath, cleanUp };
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
      await service.updateTagMutability(context.req.param('name'), context.req.valid('json'));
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
        const { archivePath, cleanUp } = await spoolToTemporaryFile(body);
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
      await service.setPolicy(context.req.param('name'), context.req.valid('json').policy);
      return context.body(null, 204);
    })
    .delete('/repositories/:name/policy', async (context) => {
      await service.deletePolicy(context.req.param('name'));
      return context.body(null, 204);
    })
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
        const { startTime, endTime, period } = context.req.valid('query');
        return context.json({
          metrics: await service.getPullCounts(context.req.param('name'), {
            startTime: new Date(startTime),
            endTime: new Date(endTime),
            period,
          }),
        });
      },
    );
}
