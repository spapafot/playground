import {
  type AnalyticsConfiguration as SdkAnalyticsConfiguration,
  DeleteBucketAnalyticsConfigurationCommand,
  GetBucketAnalyticsConfigurationCommand,
  ListBucketAnalyticsConfigurationsCommand,
  PutBucketAnalyticsConfigurationCommand,
  type StorageClassAnalysis,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import { configurationNameSchema, fromBucketArn, toBucketArn } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { assertLoadedConfiguration, readNamedConfiguration } from '../s3-named-items.js';
import { fromSdkFilter, objectFilterSchema, toSdkFilter } from '../s3-object-filter.js';

export const analyticsConfigurationSchema = z.object({
  name: configurationNameSchema,
  filter: objectFilterSchema,
  /** Where the analysis is exported to as CSV; null keeps it in the console. */
  export: z.object({ bucket: z.string().min(1), prefix: z.string() }).nullable(),
});

export type AnalyticsConfiguration = z.infer<typeof analyticsConfigurationSchema>;

export const putAnalyticsConfigurationSchema = analyticsConfigurationSchema.extend({
  /** The configuration as the page last read it, null for a new one. */
  loaded: analyticsConfigurationSchema.nullable().optional(),
});

function toAnalyticsConfiguration(
  configuration: SdkAnalyticsConfiguration,
): AnalyticsConfiguration {
  const destination =
    configuration.StorageClassAnalysis?.DataExport?.Destination?.S3BucketDestination;
  return {
    name: configuration.Id ?? '',
    filter: fromSdkFilter(configuration.Filter),
    export: destination
      ? { bucket: fromBucketArn(destination.Bucket), prefix: destination.Prefix ?? '' }
      : null,
  };
}

export async function listAnalyticsConfigurations(
  context: S3Context,
  bucket: string,
): Promise<AnalyticsConfiguration[]> {
  const configurations: AnalyticsConfiguration[] = [];
  let continuationToken: string | undefined;
  do {
    const page = await context.s3().send(
      new ListBucketAnalyticsConfigurationsCommand({
        Bucket: bucket,
        ContinuationToken: continuationToken,
      }),
    );
    configurations.push(...(page.AnalyticsConfigurationList ?? []).map(toAnalyticsConfiguration));
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);
  return configurations;
}

async function readAnalyticsConfiguration(
  context: S3Context,
  bucket: string,
  name: string,
): Promise<SdkAnalyticsConfiguration | undefined> {
  return readNamedConfiguration(async () => {
    const command = new GetBucketAnalyticsConfigurationCommand({ Bucket: bucket, Id: name });
    return (await context.s3().send(command)).AnalyticsConfiguration;
  });
}

function toSdkAnalysis(
  { export: exportTo }: AnalyticsConfiguration,
  stored: StorageClassAnalysis | undefined,
): StorageClassAnalysis {
  if (!exportTo) return {};
  const storedDestination = stored?.DataExport?.Destination?.S3BucketDestination;
  const bucketArn = toBucketArn(exportTo.bucket);
  return {
    DataExport: {
      OutputSchemaVersion: 'V_1',
      Destination: {
        S3BucketDestination: {
          Format: 'CSV',
          Bucket: bucketArn,
          // The account the bucket belongs to, which only the AWS CLI and the SDKs can set
          BucketAccountId:
            storedDestination?.Bucket === bucketArn ? storedDestination.BucketAccountId : undefined,
          Prefix: exportTo.prefix || undefined,
        },
      },
    },
  };
}

/** Creates the configuration or replaces the one with its name. */
export async function putAnalyticsConfiguration(
  context: S3Context,
  bucket: string,
  input: AnalyticsConfiguration,
  loaded?: AnalyticsConfiguration | null,
): Promise<void> {
  const { name } = input;
  const stored = await readAnalyticsConfiguration(context, bucket, name);
  assertLoadedConfiguration({
    itemLabel: 'analytics configuration',
    name,
    loaded,
    stored: stored && toAnalyticsConfiguration(stored),
  });
  await context.s3().send(
    new PutBucketAnalyticsConfigurationCommand({
      Bucket: bucket,
      Id: name,
      AnalyticsConfiguration: {
        Id: name,
        Filter: toSdkFilter(input.filter),
        StorageClassAnalysis: toSdkAnalysis(input, stored?.StorageClassAnalysis),
      },
    }),
  );
}

export async function deleteAnalyticsConfiguration(
  context: S3Context,
  bucket: string,
  name: string,
): Promise<void> {
  await context
    .s3()
    .send(new DeleteBucketAnalyticsConfigurationCommand({ Bucket: bucket, Id: name }));
}
