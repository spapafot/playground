import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import {
  MAX_ARN_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  NAME_CHARACTERS,
  replaceTagsSchema,
  tagsSchema,
} from '../schemas.js';
import { pipeLoggingChangeSchema, pipeLoggingSchema } from './pipe-logging.js';
import {
  createPipe,
  deletePipe,
  getPipe,
  listPipes,
  setPipeTags,
  startPipe,
  stopPipe,
  updatePipe,
} from './pipe-service.js';
import {
  loadedPipeSourceSchema,
  pipeFiltersSchema,
  pipeSourceKind,
  pipeSourceSettingsSchema,
} from './pipe-source.js';
import { loadedPipeTargetSchema, pipeEnrichmentSchema, pipeTargetSchema } from './pipe-target.js';
import { listTableStreams } from './table-stream-service.js';

const MAX_NAME_LENGTH = 64;
const PIPE_PATH = '/pipes/:name';

const arnSchema = z.string().max(MAX_ARN_LENGTH).startsWith('arn:', 'ARNs start with "arn:"');

const pipeFields = {
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  source: pipeSourceSettingsSchema,
  filters: pipeFiltersSchema.default([]),
  enrichment: pipeEnrichmentSchema.optional(),
  target: pipeTargetSchema,
  roleArn: arnSchema,
  logging: pipeLoggingSchema.optional(),
  kmsKeyArn: z.string().min(1).max(MAX_ARN_LENGTH).optional(),
};

const createPipeSchema = z
  .object({
    ...pipeFields,
    name: z
      .string()
      .min(1)
      .max(MAX_NAME_LENGTH)
      .regex(NAME_CHARACTERS, 'Names use letters, numbers, ., - and _'),
    state: z.enum(['RUNNING', 'STOPPED']).default('RUNNING'),
    sourceArn: arnSchema,
    tags: tagsSchema.default({}),
  })
  .superRefine(({ sourceArn, source }, context) => {
    const kind = pipeSourceKind(sourceArn);
    if (kind === 'other') {
      context.addIssue({
        code: 'custom',
        path: ['sourceArn'],
        message: 'The source must be an SQS queue, a Kinesis stream or a DynamoDB stream',
      });
    }
    if ((kind === 'kinesis' || kind === 'dynamodb') && !source.stream) {
      context.addIssue({
        code: 'custom',
        path: ['source', 'stream'],
        message: 'Stream sources need a starting position',
      });
    }
  });
const updatePipeSchema = editBody(
  { ...pipeFields, logging: pipeLoggingChangeSchema.optional() },
  z.object({
    description: z.string().optional(),
    source: loadedPipeSourceSchema,
    filters: z.array(z.string()),
    enrichment: z.object({ arn: z.string(), inputTemplate: z.string().optional() }).optional(),
    target: loadedPipeTargetSchema,
    roleArn: z.string(),
    logging: pipeLoggingChangeSchema.optional(),
    kmsKeyArn: z.string().optional(),
  }),
);
const listPipesSchema = z.object({ source: arnSchema.optional() });

export const createPipeRoutes: EventBridgeAreaRoutes = (eventbridge) =>
  new Hono()
    .get('/table-streams', async (context) =>
      context.json({ tableStreams: await listTableStreams(eventbridge) }),
    )
    .get('/pipes', validate('query', listPipesSchema), async (context) =>
      context.json({ pipes: await listPipes(eventbridge, context.req.valid('query').source) }),
    )
    .post('/pipes', validate('json', createPipeSchema), async (context) =>
      context.json({ arn: await createPipe(eventbridge, context.req.valid('json')) }, 201),
    )
    .get(PIPE_PATH, async (context) =>
      context.json({ pipe: await getPipe(eventbridge, context.req.param('name')) }),
    )
    .put(PIPE_PATH, validate('json', updatePipeSchema), async (context) => {
      const name = context.req.param('name');
      const { loaded, ...settings } = context.req.valid('json');
      return context.json({ arn: await updatePipe(eventbridge, name, settings, loaded) });
    })
    .delete(PIPE_PATH, async (context) => {
      await deletePipe(eventbridge, context.req.param('name'));
      return context.body(null, 204);
    })
    .post(`${PIPE_PATH}/start`, async (context) => {
      await startPipe(eventbridge, context.req.param('name'));
      return context.body(null, 204);
    })
    .post(`${PIPE_PATH}/stop`, async (context) => {
      await stopPipe(eventbridge, context.req.param('name'));
      return context.body(null, 204);
    })
    .put(`${PIPE_PATH}/tags`, validate('json', replaceTagsSchema), async (context) => {
      await setPipeTags(eventbridge, context.req.param('name'), context.req.valid('json'));
      return context.body(null, 204);
    });
