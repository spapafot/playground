import {
  CloudWatchClient,
  GetMetricStreamCommand,
  ListTagsForResourceCommand,
  PutMetricStreamCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMetricStreamsService, toMetricStreamDetail } from './metric-streams-service.js';

const ARN = 'arn:aws:cloudwatch:us-east-1:000000000000:metric-stream/all-metrics';
const FIREHOSE_ARN = 'arn:aws:firehose:us-east-1:000000000000:deliverystream/metrics';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/metric-stream';

const cloudwatchMock = mockClient(CloudWatchClient);
const service = createMetricStreamsService(() => new CloudWatchClient({ region: 'us-east-1' }));

function notFound(): Error {
  const error = new Error('UnknownError');
  error.name = 'ResourceNotFoundException';
  return error;
}

const input = {
  name: 'all-metrics',
  firehoseArn: FIREHOSE_ARN,
  roleArn: ROLE_ARN,
  outputFormat: 'json' as const,
  filterMode: 'include' as const,
  filters: [{ namespace: 'AWS/Lambda', metricNames: [] }],
  additionalStatistics: [{ namespace: 'AWS/Lambda', metricName: 'Duration', statistics: ['p99'] }],
};

describe('metric streams service', () => {
  beforeEach(() => {
    cloudwatchMock.reset();
  });

  it('should read the filter mode from the include or exclude filters', () => {
    expect(
      toMetricStreamDetail({ Name: 'a', ExcludeFilters: [{ Namespace: 'AWS/SQS' }] }, {}),
    ).toMatchObject({
      filterMode: 'exclude',
      filters: [{ namespace: 'AWS/SQS', metricNames: [] }],
    });
    expect(toMetricStreamDetail({ Name: 'a' }, {})).toMatchObject({
      filterMode: 'all',
      filters: [],
    });
  });

  it('should create a stream with its filters and statistics, refusing a taken name', async () => {
    // Arrange
    cloudwatchMock
      .on(GetMetricStreamCommand)
      .rejectsOnce(notFound())
      .resolves({ Name: 'all-metrics', Arn: ARN });
    cloudwatchMock.on(ListTagsForResourceCommand).resolves({ Tags: [] });

    // Act
    await service.createStream(input);
    const duplicate = service.createStream(input);

    // Assert
    expect(cloudwatchMock.commandCalls(PutMetricStreamCommand)[0]?.args[0].input).toEqual({
      Name: 'all-metrics',
      FirehoseArn: FIREHOSE_ARN,
      RoleArn: ROLE_ARN,
      OutputFormat: 'json',
      IncludeFilters: [{ Namespace: 'AWS/Lambda', MetricNames: undefined }],
      ExcludeFilters: undefined,
      StatisticsConfigurations: [
        {
          IncludeMetrics: [{ Namespace: 'AWS/Lambda', MetricName: 'Duration' }],
          AdditionalStatistics: ['p99'],
        },
      ],
      Tags: undefined,
    });
    await expect(duplicate).rejects.toMatchObject({ $metadata: { httpStatusCode: 409 } });
  });

  it('should answer 404 in its own words for a missing stream', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricStreamCommand).rejects(notFound());

    // Act
    const result = service.deleteStream('missing');

    // Assert
    await expect(result).rejects.toMatchObject({
      message: 'The metric stream missing does not exist.',
      $metadata: { httpStatusCode: 404 },
    });
  });

  it('should untag removed keys and tag the rest', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricStreamCommand).resolves({ Name: 'all-metrics', Arn: ARN });
    cloudwatchMock.on(ListTagsForResourceCommand).resolves({
      Tags: [
        { Key: 'old', Value: '1' },
        { Key: 'env', Value: 'prod' },
      ],
    });

    // Act
    await service.setTags('all-metrics', { env: 'dev' });

    // Assert
    expect(cloudwatchMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceARN: ARN,
      TagKeys: ['old'],
    });
    expect(cloudwatchMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceARN: ARN,
      Tags: [{ Key: 'env', Value: 'dev' }],
    });
  });
});
