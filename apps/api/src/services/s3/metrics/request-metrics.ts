import {
  DeleteBucketMetricsConfigurationCommand,
  ListBucketMetricsConfigurationsCommand,
  type MetricsConfiguration as SdkMetricsConfiguration,
  PutBucketMetricsConfigurationCommand,
} from '@aws-sdk/client-s3';
import { z } from 'zod';
import {
  getResourceMetrics,
  type MetricDefinition,
  type MetricSeries,
  type MetricWindow,
} from '../../shared/metric-data.js';
import { configurationNameSchema } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { fromSdkFilter, objectFilterSchema, toSdkFilter } from '../s3-object-filter.js';

const S3_NAMESPACE = 'AWS/S3';

/** Request metrics are published for each of these filters; one without conditions is bucket-wide. */
export const metricsFilterSchema = z.object({
  name: configurationNameSchema,
  filter: objectFilterSchema,
});

export type MetricsFilter = z.infer<typeof metricsFilterSchema>;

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
  return { name: configuration.Id ?? '', filter: fromSdkFilter(configuration.Filter) };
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

export async function putMetricsFilter(
  context: S3Context,
  bucket: string,
  { name, filter }: MetricsFilter,
): Promise<void> {
  await context.s3().send(
    new PutBucketMetricsConfigurationCommand({
      Bucket: bucket,
      Id: name,
      MetricsConfiguration: { Id: name, Filter: toSdkFilter(filter) },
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
