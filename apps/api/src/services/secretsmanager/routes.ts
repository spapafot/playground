import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import { isReservedTagKey, RESERVED_TAG_PREFIX } from '../shared/tags.js';
import type { LookupsService } from './lookups-service.js';
import type { SecretsManagerService } from './secretsmanager-service.js';

// AWS limits; the console's own form limits (250-character descriptions) live in the web app
const MAX_NAME_LENGTH = 512;
// The console's rule; the emulator also allows "!", which only managed rds! secrets use
const SECRET_NAME_PATTERN = /^[A-Za-z0-9/_+=.@-]+$/;
const MAX_DESCRIPTION_LENGTH = 2048;
const MAX_SECRET_STRING_LENGTH = 65536;
const MAX_KMS_KEY_ID_LENGTH = 2048;
const MAX_SECRET_ID_LENGTH = 2048;
const MAX_POLICY_LENGTH = 20480;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MIN_RECOVERY_WINDOW_DAYS = 7;
const MAX_RECOVERY_WINDOW_DAYS = 30;
const MAX_ROTATION_DAYS = 1000;
const MAX_REPLICA_REGIONS = 20;
const REGION_PATTERN = /^[a-z]{2}(-[a-z]+)+-\d+$/;
const LAMBDA_ARN_PATTERN = /^arn:aws[a-z-]*:lambda:[a-z0-9-]+:\d{12}:function:[\w-]+(:[\w$-]+)?$/;
const DURATION_PATTERN = /^([1-9]|1\d|2[0-4])h$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const NO_STORE = 'no-store';

const tagsSchema = z
  .record(
    z
      .string()
      .min(1)
      .max(MAX_TAG_KEY_LENGTH)
      .refine((key) => !isReservedTagKey(key), {
        message: `Tag keys can't start with "${RESERVED_TAG_PREFIX}"`,
      }),
    z.string().max(MAX_TAG_VALUE_LENGTH),
  )
  .refine((tags) => Object.keys(tags).length <= MAX_TAGS, {
    message: `A secret has at most ${MAX_TAGS} tags`,
  });

const kmsKeyIdSchema = z.string().min(1).max(MAX_KMS_KEY_ID_LENGTH);

const replicaRegionSchema = z.object({
  region: z.string().regex(REGION_PATTERN, 'Expected a Region code such as eu-west-1'),
  kmsKeyId: kmsKeyIdSchema.optional(),
});

const createSecretSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_NAME_LENGTH)
    .regex(
      SECRET_NAME_PATTERN,
      'Secret name must contain only alphanumeric characters and the characters /_+=.@-',
    ),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  kmsKeyId: kmsKeyIdSchema.optional(),
  secretString: z.string().min(1).max(MAX_SECRET_STRING_LENGTH),
  tags: tagsSchema.optional(),
  replicaRegions: z.array(replicaRegionSchema).max(MAX_REPLICA_REGIONS).optional(),
});

const updateSecretSchema = z
  .object({
    description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
    kmsKeyId: kmsKeyIdSchema.optional(),
  })
  .refine((input) => input.description !== undefined || input.kmsKeyId !== undefined, {
    message: 'Give a description or a KMS key',
  });

const listQuerySchema = z.object({
  includePlannedDeletion: z.enum(['true', 'false']).optional(),
});

const deleteQuerySchema = z
  .object({
    recoveryWindowInDays: z
      .string()
      .regex(WHOLE_NUMBER_PATTERN, 'Expected a whole number')
      .transform(Number)
      .pipe(z.number().min(MIN_RECOVERY_WINDOW_DAYS).max(MAX_RECOVERY_WINDOW_DAYS))
      .optional(),
    force: z.enum(['true', 'false']).optional(),
  })
  .refine((query) => (query.force === 'true') !== (query.recoveryWindowInDays !== undefined), {
    message: 'Give either recoveryWindowInDays or force=true',
  });

const valueQuerySchema = z.object({ versionId: z.string().min(1).optional() });

const secretValueSchema = z.object({
  secretString: z.string().min(1).max(MAX_SECRET_STRING_LENGTH),
  // Only the version: a request never carries the old value for a comparison
  loaded: z.object({ versionId: z.string().nullable() }).optional(),
});

const policySchema = z.object({ policy: z.string().min(1).max(MAX_POLICY_LENGTH) });

const putPolicySchema = policySchema.extend({ loaded: z.string().nullable().optional() });

const validatePolicySchema = policySchema.extend({ secretId: z.string().min(1).optional() });

const rotationSchema = z.object({
  lambdaArn: z.string().regex(LAMBDA_ARN_PATTERN, 'Expected a Lambda function ARN').optional(),
  rules: z
    .object({
      automaticallyAfterDays: z.number().int().min(1).max(MAX_ROTATION_DAYS).optional(),
      scheduleExpression: z.string().min(1).max(256).optional(),
      duration: z.string().regex(DURATION_PATTERN, 'Use whole hours from 1h to 24h').optional(),
    })
    .refine(
      (rules) =>
        (rules.automaticallyAfterDays === undefined) !== (rules.scheduleExpression === undefined),
      { message: 'Give either automaticallyAfterDays or scheduleExpression' },
    )
    .optional(),
  rotateImmediately: z.boolean().default(true),
  loaded: z
    .object({
      enabled: z.boolean(),
      lambdaArn: z.string().nullable().optional(),
      automaticallyAfterDays: z.number().nullable(),
      scheduleExpression: z.string().nullable(),
      duration: z.string().nullable(),
    })
    .optional(),
  strategy: z
    .object({
      adminSecretArn: z.string().min(1).max(MAX_SECRET_ID_LENGTH).nullable(),
      loaded: z.object({ versionId: z.string().nullable() }).optional(),
    })
    .optional(),
});

const addReplicasSchema = z.object({
  regions: z.array(replicaRegionSchema).min(1).max(MAX_REPLICA_REGIONS),
});

const removeReplicasSchema = z.object({
  regions: z.array(z.string().regex(REGION_PATTERN)).min(1).max(MAX_REPLICA_REGIONS),
});

const setTagsSchema = z.object({
  tags: tagsSchema,
  loaded: z.record(z.string(), z.string()).optional(),
});

const databasesQuerySchema = z.object({ type: z.enum(['rds', 'docdb']) });

export function createSecretsManagerRoutes(
  service: SecretsManagerService,
  lookups: LookupsService,
) {
  return new Hono()
    .get('/secrets', validate('query', listQuerySchema), async (context) => {
      const { includePlannedDeletion } = context.req.valid('query');
      return context.json({
        secrets: await service.listSecrets(includePlannedDeletion === 'true'),
      });
    })
    .post('/secrets', validate('json', createSecretSchema), async (context) => {
      const secret = await service.createSecret(context.req.valid('json'));
      return context.json({ secret }, 201);
    })
    .get('/secrets/:id', async (context) =>
      context.json({ secret: await service.getSecret(context.req.param('id')) }),
    )
    .patch('/secrets/:id', validate('json', updateSecretSchema), async (context) => {
      await service.updateSecret(context.req.param('id'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .delete('/secrets/:id', validate('query', deleteQuerySchema), async (context) => {
      const { recoveryWindowInDays } = context.req.valid('query');
      const deletion = await service.deleteSecret(
        context.req.param('id'),
        recoveryWindowInDays === undefined
          ? { force: true }
          : { force: false, recoveryWindowInDays },
      );
      return context.json({ deletion });
    })
    .post('/secrets/:id/restore', async (context) => {
      await service.restoreSecret(context.req.param('id'));
      return context.body(null, 204);
    })
    .get('/secrets/:id/value', validate('query', valueQuerySchema), async (context) => {
      const value = await service.getSecretValue(
        context.req.param('id'),
        context.req.valid('query').versionId,
      );
      context.header('Cache-Control', NO_STORE);
      return context.json({ value });
    })
    .put('/secrets/:id/value', validate('json', secretValueSchema), async (context) => {
      await service.putSecretValue(context.req.param('id'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .get('/secrets/:id/versions', async (context) =>
      context.json({ versions: await service.listVersions(context.req.param('id')) }),
    )
    .get('/secrets/:id/policy', async (context) =>
      context.json({ policy: await service.getPolicy(context.req.param('id')) }),
    )
    .put('/secrets/:id/policy', validate('json', putPolicySchema), async (context) => {
      await service.putPolicy(context.req.param('id'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .delete('/secrets/:id/policy', async (context) => {
      await service.deletePolicy(context.req.param('id'));
      return context.body(null, 204);
    })
    .post('/policy/validate', validate('json', validatePolicySchema), async (context) => {
      const { policy, secretId } = context.req.valid('json');
      return context.json({ validation: await service.validatePolicy(policy, secretId) });
    })
    .get('/secrets/:id/rotation', async (context) =>
      context.json({ rotation: await service.getRotationSettings(context.req.param('id')) }),
    )
    .put('/secrets/:id/rotation', validate('json', rotationSchema), async (context) => {
      await service.configureRotation(context.req.param('id'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .delete('/secrets/:id/rotation', async (context) => {
      await service.cancelRotation(context.req.param('id'));
      return context.body(null, 204);
    })
    .post('/secrets/:id/rotate', async (context) => {
      await service.rotateImmediately(context.req.param('id'));
      return context.body(null, 204);
    })
    .post('/secrets/:id/replicas', validate('json', addReplicasSchema), async (context) => {
      await service.addReplicas(context.req.param('id'), context.req.valid('json').regions);
      return context.body(null, 204);
    })
    .post(
      '/secrets/:id/replicas/remove',
      validate('json', removeReplicasSchema),
      async (context) => {
        await service.removeReplicas(context.req.param('id'), context.req.valid('json').regions);
        return context.body(null, 204);
      },
    )
    .put('/secrets/:id/tags', validate('json', setTagsSchema), async (context) => {
      await service.setTags(context.req.param('id'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .get('/encryption-keys', async (context) =>
      context.json({ keys: await lookups.listEncryptionKeys() }),
    )
    .get('/databases', validate('query', databasesQuerySchema), async (context) =>
      context.json({ databases: await lookups.listDatabases(context.req.valid('query').type) }),
    );
}
