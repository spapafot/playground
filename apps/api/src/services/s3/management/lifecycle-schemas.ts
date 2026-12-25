import { z } from 'zod';
import { objectFilterSchema } from '../s3-object-filter.js';

const MAX_RULE_NAME_LENGTH = 255;
const MAX_NEWER_VERSIONS = 100;

export const ruleNameSchema = z.string().trim().min(1).max(MAX_RULE_NAME_LENGTH);

const transitionStorageClassSchema = z.enum([
  'STANDARD_IA',
  'INTELLIGENT_TIERING',
  'ONEZONE_IA',
  'GLACIER_IR',
  'GLACIER',
  'DEEP_ARCHIVE',
]);
const daysSchema = z.number().int().positive();
/** S3 moves objects to some storage classes on the day they are created. */
const transitionDaysSchema = z.number().int().nonnegative();
const newerVersionsSchema = z.number().int().min(1).max(MAX_NEWER_VERSIONS).nullable();
const objectSizeSchema = z.number().int().nonnegative().nullable();

const lifecycleRuleFields = z.object({
  name: ruleNameSchema,
  enabled: z.boolean(),
  filter: objectFilterSchema.extend({
    /** Bytes; the rule applies to objects larger than this. */
    minObjectSize: objectSizeSchema.default(null),
    /** Bytes; the rule applies to objects smaller than this. */
    maxObjectSize: objectSizeSchema.default(null),
  }),
  transitions: z.array(
    z.object({ days: transitionDaysSchema, storageClass: transitionStorageClassSchema }),
  ),
  expirationDays: daysSchema.nullable(),
  deletesExpiredDeleteMarkers: z.boolean(),
  noncurrentTransitions: z.array(
    z.object({
      days: transitionDaysSchema,
      newerVersions: newerVersionsSchema,
      storageClass: transitionStorageClassSchema,
    }),
  ),
  noncurrentExpiration: z
    .object({ days: daysSchema, newerVersions: newerVersionsSchema })
    .nullable(),
  abortIncompleteUploadsDays: daysSchema.nullable(),
});

export const lifecycleRuleSchema = lifecycleRuleFields.refine(
  (rule) => rule.expirationDays === null || !rule.deletesExpiredDeleteMarkers,
  {
    message: 'Expired object delete markers are removed along with expired current versions',
    path: ['deletesExpiredDeleteMarkers'],
  },
);

export type LifecycleRuleInput = z.infer<typeof lifecycleRuleSchema>;
export type LifecycleFilter = LifecycleRuleInput['filter'];

/** A rule in the shape of the GET answer, so no storage class is refused. */
const loadedLifecycleRuleSchema = lifecycleRuleFields.extend({
  transitions: z.array(z.object({ days: z.number(), storageClass: z.string() })),
  noncurrentTransitions: z.array(
    z.object({
      days: z.number(),
      newerVersions: z.number().nullable(),
      storageClass: z.string(),
    }),
  ),
  usesDates: z.boolean(),
});

export type LoadedLifecycleRule = z.infer<typeof loadedLifecycleRuleSchema>;

export const editLifecycleRuleSchema = lifecycleRuleSchema.and(
  z.object({
    /** The rule as the page last read it, null when it was deleted by then. */
    loaded: loadedLifecycleRuleSchema.nullable().optional(),
  }),
);

export const transitionMinimumSizeSchema = z.object({
  transitionMinimumSize: z.enum(['all_storage_classes_128K', 'varies_by_storage_class']),
});

export type TransitionMinimumSize = z.infer<
  typeof transitionMinimumSizeSchema
>['transitionMinimumSize'];
