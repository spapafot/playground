import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import { isReservedTagKey, RESERVED_TAG_PREFIX } from '../shared/tags.js';
import { PUBLIC_PARAMETER_SERVICES } from './parameter-names.js';
import type { SettingsService } from './settings-service.js';
import type { SsmService } from './ssm-service.js';

const MAX_NAME_LENGTH = 1011;
const NAME_PATTERN = /^[A-Za-z0-9_.\-/]+$/;
const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_PATTERN_LENGTH = 1024;
const MAX_KEY_ID_LENGTH = 2048;
const MAX_DATA_TYPE_LENGTH = 128;
// The advanced tier; the emulator checks the smaller limit of the standard tier
const MAX_VALUE_LENGTH = 8192;
const MAX_POLICIES = 10;
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_LABELS = 10;
const LABEL_PATTERN = /^(?!\d|aws|ssm)[a-z0-9._-]{1,100}$/i;
const FILTER_KEY_PATTERN = /^(Name|Tier|Type|KeyId|DataType|Path|tag:.+)$/;
const MAX_FILTERS = 20;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const NO_STORE = 'no-store';

const PARAMETER_TYPES = ['String', 'StringList', 'SecureString'] as const;
const TIERS = ['Standard', 'Advanced', 'Intelligent-Tiering'] as const;

/** AWS counts characters, not UTF-16 units, so an emoji counts once. */
const valueSchema = z
  .string()
  .min(1)
  .refine((value) => [...value].length <= MAX_VALUE_LENGTH, {
    message: `A value has at most ${MAX_VALUE_LENGTH} characters`,
  });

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
    message: `A parameter has at most ${MAX_TAGS} tags`,
  });

const settingsShape = {
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  tier: z.enum(TIERS).optional(),
  dataType: z.string().min(1).max(MAX_DATA_TYPE_LENGTH).optional(),
  keyId: z.string().min(1).max(MAX_KEY_ID_LENGTH).optional(),
  allowedPattern: z.string().max(MAX_PATTERN_LENGTH).optional(),
  // As AWS writes them, so that a policy that Playground does not know passes unchanged
  policies: z
    .array(z.looseObject({ Type: z.string().min(1) }))
    .max(MAX_POLICIES)
    .optional(),
};

const createParameterSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_NAME_LENGTH)
    .regex(NAME_PATTERN, 'Use only letters, numbers and the characters _ . - /'),
  type: z.enum(PARAMETER_TYPES),
  value: valueSchema,
  ...settingsShape,
  tags: tagsSchema.optional(),
});

const updateParameterSchema = z
  .object({
    value: valueSchema.optional(),
    ...settingsShape,
    loaded: z
      .object({ version: z.number().int(), lastModifiedDate: z.string().nullable() })
      .optional(),
  })
  .refine(
    (input) =>
      Object.entries(input).some(([field, value]) => field !== 'loaded' && value !== undefined),
    { message: 'Give at least one change' },
  );

const filtersSchema = z
  .array(
    z.object({
      key: z.string().regex(FILTER_KEY_PATTERN, 'Unknown filter'),
      option: z.enum(['Equals', 'BeginsWith', 'Contains', 'OneLevel', 'Recursive']).optional(),
      values: z.array(z.string().min(1)).min(1).optional(),
    }),
  )
  .max(MAX_FILTERS);

const listQuerySchema = z.object({
  filters: z
    .string()
    .transform((text, context): unknown => {
      try {
        return JSON.parse(text);
      } catch {
        context.addIssue({ code: 'custom', message: 'Expected JSON' });
        return z.NEVER;
      }
    })
    .pipe(filtersSchema)
    .optional(),
});

const deleteSchema = z.object({ names: z.array(z.string().min(1)).min(1) });

const publicQuerySchema = z.object({ service: z.enum(PUBLIC_PARAMETER_SERVICES) });

const versionSchema = z
  .string()
  .regex(WHOLE_NUMBER_PATTERN, 'Expected a version number')
  .transform(Number);

const versionParamSchema = z.object({ name: z.string().min(1), version: versionSchema });

const valueQuerySchema = z.object({ version: versionSchema.optional() });

const labelsSchema = z.object({
  labels: z
    .array(
      z
        .string()
        .regex(
          LABEL_PATTERN,
          'A label has up to 100 letters, numbers, periods, hyphens or underscores and does not begin with a number, aws or ssm',
        ),
    )
    .max(MAX_LABELS),
  loaded: z.array(z.string()),
});

const setTagsSchema = z.object({
  tags: tagsSchema,
  loaded: z.record(z.string(), z.string()).optional(),
});

const updateSettingsSchema = z
  .object({ defaultTier: z.enum(TIERS).optional(), highThroughput: z.boolean().optional() })
  .refine((input) => input.defaultTier !== undefined || input.highThroughput !== undefined, {
    message: 'Give at least one setting',
  });

export function createSsmRoutes(service: SsmService, settings: SettingsService) {
  return (
    new Hono()
      .get('/parameters', validate('query', listQuerySchema), async (context) =>
        context.json({
          parameters: await service.listParameters(context.req.valid('query').filters ?? []),
        }),
      )
      .post('/parameters', validate('json', createParameterSchema), async (context) => {
        const parameter = await service.createParameter(context.req.valid('json'));
        return context.json({ parameter }, 201);
      })
      .post('/parameters/delete', validate('json', deleteSchema), async (context) =>
        context.json({
          deletion: await service.deleteParameters(context.req.valid('json').names),
        }),
      )
      // A name with levels holds slashes, so it is one URL-encoded segment
      .get('/parameters/:name', async (context) =>
        context.json({ parameter: await service.getParameter(context.req.param('name')) }),
      )
      .put('/parameters/:name', validate('json', updateParameterSchema), async (context) =>
        context.json({
          parameter: await service.updateParameter(
            context.req.param('name'),
            context.req.valid('json'),
          ),
        }),
      )
      .get('/parameters/:name/value', validate('query', valueQuerySchema), async (context) => {
        const value = await service.getDecryptedValue(
          context.req.param('name'),
          context.req.valid('query').version,
        );
        context.header('Cache-Control', NO_STORE);
        return context.json({ value });
      })
      .get('/parameters/:name/history', async (context) =>
        context.json({ versions: await service.getHistory(context.req.param('name')) }),
      )
      .put(
        '/parameters/:name/versions/:version/labels',
        validate('param', versionParamSchema),
        validate('json', labelsSchema),
        async (context) => {
          const { name, version } = context.req.valid('param');
          await service.setLabels(name, version, context.req.valid('json'));
          return context.body(null, 204);
        },
      )
      .get('/parameters/:name/tags', async (context) =>
        context.json({ tags: await service.getTags(context.req.param('name')) }),
      )
      .put('/parameters/:name/tags', validate('json', setTagsSchema), async (context) => {
        await service.setTags(context.req.param('name'), context.req.valid('json'));
        return context.body(null, 204);
      })
      .get('/public-parameters/services', (context) =>
        context.json({ services: PUBLIC_PARAMETER_SERVICES }),
      )
      .get('/public-parameters', validate('query', publicQuerySchema), async (context) =>
        context.json({
          parameters: await service.listPublicParameters(context.req.valid('query').service),
        }),
      )
      .get('/settings', async (context) => context.json({ settings: await settings.getSettings() }))
      .put('/settings', validate('json', updateSettingsSchema), async (context) => {
        await settings.updateSettings(context.req.valid('json'));
        return context.body(null, 204);
      })
  );
}
