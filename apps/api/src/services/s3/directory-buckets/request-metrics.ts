import {
  DeleteBucketMetricsConfigurationCommand,
  GetBucketMetricsConfigurationCommand,
  ListBucketMetricsConfigurationsCommand,
  PutBucketMetricsConfigurationCommand,
  type MetricsConfiguration,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import { assertLoadedConfiguration, readNamedConfiguration } from '../s3-named-items.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';

// S3's rule for metrics configuration IDs
const FILTER_NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

export const filterNameSchema = z
  .string()
  .regex(FILTER_NAME_PATTERN, 'Use up to 64 letters, numbers, periods, hyphens and underscores');

export const requestMetricsFilterBodySchema = z.object({
  /** The directory (prefix) the filter counts requests for, or null for the whole bucket. */
  prefix: z.string().min(1).nullable(),
});

export interface NewRequestMetricsFilter {
  name: string;
  prefix: string | null;
}

export interface RequestMetricsFilter extends NewRequestMetricsFilter {
  /** Set by the AWS CLI or an SDK, which can limit a filter to one access point. */
  accessPointArn: string | null;
}

function toFilter(configuration: MetricsConfiguration): RequestMetricsFilter {
  const filter = configuration.Filter;
  return {
    name: configuration.Id ?? '',
    prefix: filter?.Prefix ?? filter?.And?.Prefix ?? null,
    accessPointArn: filter?.AccessPointArn ?? filter?.And?.AccessPointArn ?? null,
  };
}

export async function listRequestMetricsFilters(
  context: S3AreaContext,
  bucket: string,
): Promise<RequestMetricsFilter[]> {
  const filters: RequestMetricsFilter[] = [];
  let ContinuationToken: string | undefined;
  do {
    const page = await context
      .s3()
      .send(new ListBucketMetricsConfigurationsCommand({ Bucket: bucket, ContinuationToken }));
    filters.push(...(page.MetricsConfigurationList ?? []).map(toFilter));
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);
  return filters;
}

/** Creates a filter. S3 would replace one of the same name without a word. */
export async function createRequestMetricsFilter(
  context: S3AreaContext,
  bucket: string,
  filter: NewRequestMetricsFilter,
): Promise<void> {
  const stored = await readNamedConfiguration(async () => {
    const response = await context
      .s3()
      .send(new GetBucketMetricsConfigurationCommand({ Bucket: bucket, Id: filter.name }));
    return response.MetricsConfiguration;
  });
  assertLoadedConfiguration({
    itemLabel: 'request metrics filter',
    name: filter.name,
    loaded: null,
    stored,
  });
  await context.s3().send(
    new PutBucketMetricsConfigurationCommand({
      Bucket: bucket,
      Id: filter.name,
      MetricsConfiguration: {
        Id: filter.name,
        Filter: filter.prefix === null ? undefined : { Prefix: filter.prefix },
      },
    }),
  );
}

export async function deleteRequestMetricsFilter(
  context: S3AreaContext,
  bucket: string,
  name: string,
): Promise<void> {
  await context
    .s3()
    .send(new DeleteBucketMetricsConfigurationCommand({ Bucket: bucket, Id: name }));
}
