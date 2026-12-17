import {
  type AnalyticsConfiguration as SdkAnalyticsConfiguration,
  DeleteBucketAnalyticsConfigurationCommand,
  ListBucketAnalyticsConfigurationsCommand,
  PutBucketAnalyticsConfigurationCommand,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import { configurationNameSchema, fromBucketArn, toBucketArn } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { fromSdkFilter, objectFilterSchema, toSdkFilter } from '../s3-object-filter.js';

export const analyticsConfigurationSchema = z.object({
  name: configurationNameSchema,
  filter: objectFilterSchema,
  /** Where the analysis is exported to as CSV; null keeps it in the console. */
  export: z.object({ bucket: z.string().min(1), prefix: z.string() }).nullable(),
});

export type AnalyticsConfiguration = z.infer<typeof analyticsConfigurationSchema>;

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

export async function putAnalyticsConfiguration(
  context: S3Context,
  bucket: string,
  input: AnalyticsConfiguration,
): Promise<void> {
  await context.s3().send(
    new PutBucketAnalyticsConfigurationCommand({
      Bucket: bucket,
      Id: input.name,
      AnalyticsConfiguration: {
        Id: input.name,
        Filter: toSdkFilter(input.filter),
        StorageClassAnalysis: input.export
          ? {
              DataExport: {
                OutputSchemaVersion: 'V_1',
                Destination: {
                  S3BucketDestination: {
                    Format: 'CSV',
                    Bucket: toBucketArn(input.export.bucket),
                    Prefix: input.export.prefix || undefined,
                  },
                },
              },
            }
          : {},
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
