import {
  DeleteBucketMetricsConfigurationCommand,
  GetBucketMetricsConfigurationCommand,
  ListBucketMetricsConfigurationsCommand,
  type MetricsConfiguration as SdkMetricsConfiguration,
  type MetricsFilter as SdkMetricsFilter,
  PutBucketMetricsConfigurationCommand,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';
import { configurationNameSchema, toTagSet } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { assertLoadedConfiguration, readNamedConfiguration } from '../s3-named-items.js';
import {
  fromSdkFilter,
  type ObjectFilter,
  objectFilterSchema,
  toSdkFilter,
} from '../s3-object-filter.js';

const S3_NAMESPACE = 'AWS/S3';

/** Request metrics are published for each of these filters; one without conditions is bucket-wide. */
export const metricsFilterSchema = z.object({
  name: configurationNameSchema,
  filter: objectFilterSchema,
});

export type MetricsFilterInput = z.infer<typeof metricsFilterSchema>;

export interface MetricsFilter extends MetricsFilterInput {
  /** Only the AWS CLI and the SDKs can limit a filter to one access point. Null without one. */
  accessPointArn: string | null;
}

export const putMetricsFilterSchema = metricsFilterSchema.extend({
  /** The filter as the page last read it, null for a new one. */
  loaded: metricsFilterSchema
    .extend({ accessPointArn: z.string().nullable() })
    .nullable()
    .optional(),
});

function defineMetric(id: string, metricName: string, stat: string): MetricDefinition {
  return { id, label: metricName, metricName, stat };
}

/** The request metrics S3 publishes, with the statistic the console graphs. */
const REQUEST_METRICS = [
  defineMetric('allRequests', 'AllRequests', 'Sum'),
  defineMetric('getRequests', 'GetRequests', 'Sum'),
  defineMetric('putRequests', 'PutRequests', 'Sum'),
  defineMetric('deleteRequests', 'DeleteRequests', 'Sum'),
  defineMetric('headRequests', 'HeadRequests', 'Sum'),
  defineMetric('postRequests', 'PostRequests', 'Sum'),
  defineMetric('listRequests', 'ListRequests', 'Sum'),
  defineMetric('bytesDownloaded', 'BytesDownloaded', 'Sum'),
  defineMetric('bytesUploaded', 'BytesUploaded', 'Sum'),
  defineMetric('clientErrors', '4xxErrors', 'Sum'),
  defineMetric('serverErrors', '5xxErrors', 'Sum'),
  defineMetric('firstByteLatency', 'FirstByteLatency', 'Average'),
  defineMetric('totalRequestLatency', 'TotalRequestLatency', 'Average'),
];

function toMetricsFilter(configuration: SdkMetricsConfiguration): MetricsFilter {
  const { Id: name = '', Filter: filter } = configuration;
  return {
    name,
    filter: fromSdkFilter(filter),
    accessPointArn: filter?.AccessPointArn ?? filter?.And?.AccessPointArn ?? null,
  };
}

export async function listMetricsFilters(
  context: S3Context,
  bucket: string,
): Promise<MetricsFilter[]> {
  const filters: MetricsFilter[] = [];
  let continuationToken: string | undefined;
  do {
    const page = await context.s3().send(
      new ListBucketMetricsConfigurationsCommand({
        Bucket: bucket,
        ContinuationToken: continuationToken,
      }),
    );
    filters.push(...(page.MetricsConfigurationList ?? []).map(toMetricsFilter));
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);
  return filters;
}

/** The form can't change the access point, so that part stays. */
function toSdkMetricsFilter(
  filter: ObjectFilter,
  accessPointArn: string | null,
): SdkMetricsFilter | undefined {
  if (!accessPointArn) return toSdkFilter(filter);
  const tags = toTagSet(filter.tags);
  if (!filter.prefix && tags.length === 0) return { AccessPointArn: accessPointArn };
  return {
    And: {
      Prefix: filter.prefix || undefined,
      Tags: tags.length > 0 ? tags : undefined,
      AccessPointArn: accessPointArn,
    },
  };
}

async function readMetricsConfiguration(
  context: S3Context,
  bucket: string,
  name: string,
): Promise<SdkMetricsConfiguration | undefined> {
  return readNamedConfiguration(async () => {
    const command = new GetBucketMetricsConfigurationCommand({ Bucket: bucket, Id: name });
    return (await context.s3().send(command)).MetricsConfiguration;
  });
}

/** Creates the filter or replaces the one with its name. */
export async function putMetricsFilter(
  context: S3Context,
  bucket: string,
  { name, filter }: MetricsFilterInput,
  loaded?: MetricsFilter | null,
): Promise<void> {
  const configuration = await readMetricsConfiguration(context, bucket, name);
  const stored = configuration && toMetricsFilter(configuration);
  assertLoadedConfiguration({ itemLabel: 'filter', name, loaded, stored });
  await context.s3().send(
    new PutBucketMetricsConfigurationCommand({
      Bucket: bucket,
      Id: name,
      MetricsConfiguration: {
        Id: name,
        Filter: toSdkMetricsFilter(filter, stored?.accessPointArn ?? null),
      },
    }),
  );
}

export async function deleteMetricsFilter(
  context: S3Context,
  bucket: string,
  name: string,
): Promise<void> {
  await context
    .s3()
    .send(new DeleteBucketMetricsConfigurationCommand({ Bucket: bucket, Id: name }));
}

export async function getRequestMetrics(
  context: S3Context,
  bucket: string,
  filterName: string,
  window: MetricWindow,
): Promise<MetricSeries[]> {
  return getResourceMetrics(context.cloudWatch(), {
    namespace: S3_NAMESPACE,
    dimensions: [
      { Name: 'BucketName', Value: bucket },
      { Name: 'FilterId', Value: filterName },
    ],
    metrics: REQUEST_METRICS,
    window,
  });
}
