import {
  DeleteBucketIntelligentTieringConfigurationCommand,
  GetBucketIntelligentTieringConfigurationCommand,
  type IntelligentTieringConfiguration,
  ListBucketIntelligentTieringConfigurationsCommand,
  PutBucketIntelligentTieringConfigurationCommand,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import { configurationNameSchema } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { assertLoadedConfiguration, readNamedConfiguration } from '../s3-named-items.js';
import { fromSdkFilter, objectFilterSchema, toSdkFilter } from '../s3-object-filter.js';

const ARCHIVE_ACCESS = 'ARCHIVE_ACCESS';
const DEEP_ARCHIVE_ACCESS = 'DEEP_ARCHIVE_ACCESS';

const daysSchema = z.number().int().positive().nullable();

const archiveConfigurationFields = z.object({
  name: configurationNameSchema,
  enabled: z.boolean(),
  filter: objectFilterSchema,
  /** Days without access before an object moves to the tier; null leaves the tier out. */
  archiveAccessDays: daysSchema,
  deepArchiveAccessDays: daysSchema,
});

export const archiveConfigurationSchema = archiveConfigurationFields
  .extend({
    /** The configuration as the page last read it, null for a new one. */
    loaded: archiveConfigurationFields.nullable().optional(),
  })
  .refine((input) => input.archiveAccessDays !== null || input.deepArchiveAccessDays !== null, {
    message: 'Choose at least one archive access tier',
  });

export type ArchiveConfiguration = z.infer<typeof archiveConfigurationFields>;

function toArchiveConfiguration(
  configuration: IntelligentTieringConfiguration,
): ArchiveConfiguration {
  const daysOf = (tier: string) =>
    configuration.Tierings?.find((tiering) => tiering.AccessTier === tier)?.Days ?? null;
  return {
    name: configuration.Id ?? '',
    enabled: configuration.Status === 'Enabled',
    filter: fromSdkFilter(configuration.Filter),
    archiveAccessDays: daysOf(ARCHIVE_ACCESS),
    deepArchiveAccessDays: daysOf(DEEP_ARCHIVE_ACCESS),
  };
}

export async function listArchiveConfigurations(
  context: S3Context,
  bucket: string,
): Promise<ArchiveConfiguration[]> {
  const configurations: ArchiveConfiguration[] = [];
  let continuationToken: string | undefined;
  do {
    const page = await context.s3().send(
      new ListBucketIntelligentTieringConfigurationsCommand({
        Bucket: bucket,
        ContinuationToken: continuationToken,
      }),
    );
    configurations.push(
      ...(page.IntelligentTieringConfigurationList ?? []).map(toArchiveConfiguration),
    );
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);
  return configurations;
}

async function readArchiveConfiguration(
  context: S3Context,
  bucket: string,
  name: string,
): Promise<ArchiveConfiguration | undefined> {
  return readNamedConfiguration(async () => {
    const { IntelligentTieringConfiguration: stored } = await context
      .s3()
      .send(new GetBucketIntelligentTieringConfigurationCommand({ Bucket: bucket, Id: name }));
    return stored && toArchiveConfiguration(stored);
  });
}

/** Creates the configuration or replaces the one with its name. */
export async function putArchiveConfiguration(
  context: S3Context,
  bucket: string,
  input: ArchiveConfiguration,
  loaded?: ArchiveConfiguration | null,
): Promise<void> {
  if (loaded !== undefined) {
    assertLoadedConfiguration({
      itemLabel: 'archive configuration',
      name: input.name,
      loaded,
      stored: await readArchiveConfiguration(context, bucket, input.name),
    });
  }
  const tierings = [
    { AccessTier: ARCHIVE_ACCESS, Days: input.archiveAccessDays },
    { AccessTier: DEEP_ARCHIVE_ACCESS, Days: input.deepArchiveAccessDays },
  ] as const;
  await context.s3().send(
    new PutBucketIntelligentTieringConfigurationCommand({
      Bucket: bucket,
      Id: input.name,
      IntelligentTieringConfiguration: {
        Id: input.name,
        Status: input.enabled ? 'Enabled' : 'Disabled',
        Filter: toSdkFilter(input.filter),
        Tierings: tierings.flatMap((tiering) =>
          tiering.Days === null ? [] : [{ AccessTier: tiering.AccessTier, Days: tiering.Days }],
        ),
      },
    }),
  );
}

export async function deleteArchiveConfiguration(
  context: S3Context,
  bucket: string,
  name: string,
): Promise<void> {
  await context
    .s3()
    .send(new DeleteBucketIntelligentTieringConfigurationCommand({ Bucket: bucket, Id: name }));
}
