import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  ALLOWED_IMAGES_STATES,
  BURSTABLE_FAMILIES,
  CPU_CREDIT_OPTIONS,
  ENABLED_STATES,
  HTTP_TOKENS_STATES,
  RESOURCE_VISIBILITIES,
  SNAPSHOT_BLOCK_STATES,
  createSettingsService,
} from './settings-service.js';

// The IMDS response hop limit EC2 accepts
const MIN_HOP_LIMIT = 1;
const MAX_HOP_LIMIT = 64;
const HTTP_NO_CONTENT = 204;

const enabledSchema = z.object({ enabled: z.boolean() });
const imageBlockSchema = z.object({ blocked: z.boolean() });
const snapshotBlockSchema = z.object({ state: z.enum(SNAPSHOT_BLOCK_STATES) });

// null is "No preference"
const metadataDefaultsSchema = z
  .object({
    httpEndpoint: z.enum(ENABLED_STATES).nullable(),
    httpTokens: z.enum(HTTP_TOKENS_STATES).nullable(),
    httpTokensEnforced: z.enum(ENABLED_STATES).nullable(),
    httpPutResponseHopLimit: z.number().int().min(MIN_HOP_LIMIT).max(MAX_HOP_LIMIT).nullable(),
    instanceMetadataTags: z.enum(ENABLED_STATES).nullable(),
  })
  .partial();

// The limits of ReplaceImageCriteriaInAllowedImagesSettings
const MAX_IMAGE_CRITERIA = 10;
const MAX_IMAGE_PROVIDERS = 200;
const MAX_CRITERION_VALUES = 50;

// EC2 accepts an empty condition with success and stores nothing of it
const EMPTY_CONDITION_MESSAGE = 'Enter at least one value, or leave the condition out';

const textSchema = z.string().min(1);
const daysSchema = z.number().int().min(0);

function valuesSchema(maxValues: number) {
  return z.array(textSchema).min(1, EMPTY_CONDITION_MESSAGE).max(maxValues);
}

function unknownKeysMessage(issue: z.core.$ZodRawIssue): string | undefined {
  if (issue.code !== 'unrecognized_keys') return undefined;
  return `EC2 has no condition ${issue.keys.map((key) => `"${key}"`).join(', ')}`;
}

// Strict, so a misspelled criterion is refused instead of being dropped without a word
const imageCriterionSchema = z
  .strictObject(
    {
      ImageProviders: valuesSchema(MAX_IMAGE_PROVIDERS).optional(),
      MarketplaceProductCodes: valuesSchema(MAX_CRITERION_VALUES).optional(),
      ImageNames: valuesSchema(MAX_CRITERION_VALUES).optional(),
      CreationDateCondition: z.strictObject({ MaximumDaysSinceCreated: daysSchema }).optional(),
      DeprecationTimeCondition: z
        .strictObject({ MaximumDaysSinceDeprecated: daysSchema })
        .optional(),
      ImageWatermarks: z
        .array(
          z
            .strictObject({
              WatermarkKey: textSchema.optional(),
              SourceImageRegion: textSchema.optional(),
              MaximumDaysSinceSourceImageCreated: daysSchema.optional(),
              MaximumDaysSinceWatermarkCreated: daysSchema.optional(),
            })
            .refine((watermark) => Object.keys(watermark).length > 0, EMPTY_CONDITION_MESSAGE),
        )
        .min(1, EMPTY_CONDITION_MESSAGE)
        .max(MAX_CRITERION_VALUES)
        .optional(),
    },
    { error: unknownKeysMessage },
  )
  .refine((criterion) => Object.keys(criterion).length > 0, {
    message: 'Each criterion needs at least one condition',
  });
const allowedImagesSchema = z.object({
  /** The settings that the page showed, as the API answered them. */
  loaded: z.object({
    state: z.enum(ALLOWED_IMAGES_STATES),
    imageCriteria: z.array(z.record(z.string(), z.unknown())),
  }),
  state: z.enum(ALLOWED_IMAGES_STATES),
  imageCriteria: z.array(imageCriterionSchema).max(MAX_IMAGE_CRITERIA),
});
const visibilitySchema = z.object({ defaultVisibility: z.enum(RESOURCE_VISIBILITIES) });

const familyParam = z.object({ instanceFamily: z.enum(BURSTABLE_FAMILIES) });
const creditSchema = z.object({ cpuCredits: z.enum(CPU_CREDIT_OPTIONS) });

/** Mounted at /api/ec2/settings: the account-wide EC2 settings of the Region. */
export function createSettingsRoutes(clients: Ec2Context) {
  const service = createSettingsService(clients.ec2);
  return new Hono()
    .get('/data-protection', async (context) =>
      context.json({ dataProtection: await service.getDataProtection() }),
    )
    .put('/ebs-encryption', validate('json', enabledSchema), async (context) => {
      await service.setEbsEncryptionByDefault(context.req.valid('json').enabled);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .put('/image-block-public-access', validate('json', imageBlockSchema), async (context) => {
      await service.setImageBlockPublicAccess(context.req.valid('json').blocked);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .put(
      '/snapshot-block-public-access',
      validate('json', snapshotBlockSchema),
      async (context) => {
        await service.setSnapshotBlockPublicAccess(context.req.valid('json').state);
        return context.body(null, HTTP_NO_CONTENT);
      },
    )
    .put(
      '/instance-metadata-defaults',
      validate('json', metadataDefaultsSchema),
      async (context) => {
        await service.setInstanceMetadataDefaults(context.req.valid('json'));
        return context.body(null, HTTP_NO_CONTENT);
      },
    )
    .get('/allowed-images', async (context) =>
      context.json({ allowedImages: await service.getAllowedImages() }),
    )
    .put('/allowed-images', validate('json', allowedImagesSchema), async (context) => {
      const { loaded, ...settings } = context.req.valid('json');
      await service.setAllowedImages(settings, loaded);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .get('/managed-resource-visibility', async (context) =>
      context.json({
        managedResourceVisibility: {
          defaultVisibility: await service.getManagedResourceVisibility(),
        },
      }),
    )
    .put('/managed-resource-visibility', validate('json', visibilitySchema), async (context) => {
      await service.setManagedResourceVisibility(context.req.valid('json').defaultVisibility);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .get('/serial-console', async (context) =>
      context.json({ serialConsoleAccess: { enabled: await service.getSerialConsoleAccess() } }),
    )
    .put('/serial-console', validate('json', enabledSchema), async (context) => {
      await service.setSerialConsoleAccess(context.req.valid('json').enabled);
      return context.body(null, HTTP_NO_CONTENT);
    })
    .get('/zones', async (context) => context.json({ zones: await service.listZones() }))
    .get('/credit-specifications', async (context) =>
      context.json({ creditSpecifications: await service.listCreditSpecifications() }),
    )
    .put(
      '/credit-specifications/:instanceFamily',
      validate('param', familyParam),
      validate('json', creditSchema),
      async (context) => {
        await service.setCreditSpecification(
          context.req.valid('param').instanceFamily,
          context.req.valid('json').cpuCredits,
        );
        return context.body(null, HTTP_NO_CONTENT);
      },
    );
}
