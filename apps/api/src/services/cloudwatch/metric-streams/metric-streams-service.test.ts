import {
  CloudWatchClient,
  GetMetricStreamCommand,
  ListTagsForResourceCommand,
  PutMetricStreamCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { toApiError } from '../../../emulator/errors.js';
import {
  createMetricStreamsService,
  METRIC_STREAM_ROLE_DESCRIPTION,
  ROLE_NAME_TAKEN_ERROR,
  toMetricStreamDetail,
} from './metric-streams-service.js';

const ARN = 'arn:aws:cloudwatch:us-east-1:000000000000:metric-stream/all-metrics';
const FIREHOSE_ARN = 'arn:aws:firehose:us-east-1:000000000000:deliverystream/metrics';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/metric-stream';

const NEW_ROLE_NAME = 'MetricStreams-all-metrics';
const NEW_ROLE_ARN = `arn:aws:iam::000000000000:role/${NEW_ROLE_NAME}`;
const NEW_ROLE = {
  RoleName: NEW_ROLE_NAME,
  Arn: NEW_ROLE_ARN,
  Path: '/',
  RoleId: 'AROAEXAMPLE',
  CreateDate: new Date('2026-12-18T08:00:00Z'),
  Description: METRIC_STREAM_ROLE_DESCRIPTION,
};

const cloudwatchMock = mockClient(CloudWatchClient);
const iamMock = mockClient(IAMClient);
const service = createMetricStreamsService(
  () => new CloudWatchClient({ region: 'us-east-1' }),
  () => new IAMClient({ region: 'us-east-1' }),
);

function notFound(): Error {
  const error = new Error('UnknownError');
  error.name = 'ResourceNotFoundException';
  return error;
}

const input = {
  name: 'all-metrics',
  firehoseArn: FIREHOSE_ARN,
  role: { roleArn: ROLE_ARN },
  outputFormat: 'json' as const,
  filterMode: 'include' as const,
  filters: [{ namespace: 'AWS/Lambda', metricNames: [] }],
  additionalStatistics: [{ namespace: 'AWS/Lambda', metricName: 'Duration', statistics: ['p99'] }],
};

describe('metric streams service', () => {
  beforeEach(() => {
    cloudwatchMock.reset();
    iamMock.reset();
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

  it('should create a new role that trusts metric streams and may write to the stream', async () => {
    // Arrange
    cloudwatchMock
      .on(GetMetricStreamCommand)
      .rejectsOnce(notFound())
      .resolves({ Name: 'all-metrics', Arn: ARN });
    cloudwatchMock.on(ListTagsForResourceCommand).resolves({ Tags: [] });
    iamMock.on(CreateRoleCommand).resolves({ Role: NEW_ROLE });

    // Act
    await service.createStream({ ...input, role: { newRoleName: NEW_ROLE_NAME } });

    // Assert
    const roleInput = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
    expect(JSON.parse(roleInput?.AssumeRolePolicyDocument ?? '{}')).toMatchObject({
      Statement: [{ Principal: { Service: 'streams.metrics.cloudwatch.amazonaws.com' } }],
    });
    const policyInput = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
    expect(JSON.parse(policyInput?.PolicyDocument ?? '{}')).toMatchObject({
      Statement: [
        { Action: ['firehose:PutRecord', 'firehose:PutRecordBatch'], Resource: FIREHOSE_ARN },
      ],
    });
    expect(cloudwatchMock.commandCalls(PutMetricStreamCommand)[0]?.args[0].input.RoleArn).toBe(
      NEW_ROLE_ARN,
    );
  });

  it('should remove the role it made when the stream is refused', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricStreamCommand).rejects(notFound());
    cloudwatchMock.on(PutMetricStreamCommand).rejects(new Error('Invalid Role ARN'));
    iamMock.on(CreateRoleCommand).resolves({ Role: NEW_ROLE });
    iamMock.on(GetRoleCommand).resolves({ Role: NEW_ROLE });
    iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: ['PlaygroundMetricStreamPolicy'] });

    // Act
    const result = service.createStream({ ...input, role: { newRoleName: NEW_ROLE_NAME } });

    // Assert
    await expect(result).rejects.toThrow('Invalid Role ARN');
    expect(iamMock.commandCalls(DeleteRolePolicyCommand)).toHaveLength(1);
    expect(iamMock.commandCalls(DeleteRoleCommand)[0]?.args[0].input).toEqual({
      RoleName: NEW_ROLE_NAME,
    });
  });

  it('should keep a role of the same name that it did not make', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricStreamCommand).rejects(notFound());
    const taken = new Error('Role with name MetricStreams-all-metrics already exists.');
    taken.name = 'EntityAlreadyExistsException';
    iamMock.on(CreateRoleCommand).rejects(taken);

    // Act
    const error: unknown = await service
      .createStream({ ...input, role: { newRoleName: NEW_ROLE_NAME } })
      .catch((e) => e);

    // Assert: a 400 in the form's words, which it shows on the role name field
    expect(toApiError(error)).toEqual({
      status: 400,
      code: ROLE_NAME_TAKEN_ERROR,
      message: `A role named ${NEW_ROLE_NAME} already exists. Choose it as an existing role or enter another name.`,
    });
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(0);
    expect(cloudwatchMock.commandCalls(PutMetricStreamCommand)).toHaveLength(0);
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

  describe('updateStream', () => {
    const { name, ...opened } = input;
    const stored = {
      Name: name,
      Arn: ARN,
      FirehoseArn: FIREHOSE_ARN,
      RoleArn: ROLE_ARN,
      OutputFormat: 'json' as const,
      IncludeLinkedAccountsMetrics: true,
      StatisticsConfigurations: [
        {
          IncludeMetrics: [
            { Namespace: 'AWS/Lambda', MetricName: 'Duration' },
            { Namespace: 'AWS/Lambda', MetricName: 'Errors' },
          ],
          AdditionalStatistics: ['p99'],
        },
      ],
    };
    const loaded = {
      ...opened,
      filterMode: 'all' as const,
      filters: [],
      additionalStatistics: [
        { namespace: 'AWS/Lambda', metricName: 'Duration', statistics: ['p99'] },
        { namespace: 'AWS/Lambda', metricName: 'Errors', statistics: ['p99'] },
      ],
    };

    beforeEach(() => {
      cloudwatchMock.on(ListTagsForResourceCommand).resolves({ Tags: [] });
      cloudwatchMock.on(PutMetricStreamCommand).resolves({});
    });

    it('should keep the settings without a field and a change made elsewhere', async () => {
      // Arrange: somebody else chose namespaces while the form was open
      const includeFilters = [{ Namespace: 'AWS/SQS', MetricNames: undefined }];
      cloudwatchMock
        .on(GetMetricStreamCommand)
        .resolves({ ...stored, IncludeFilters: includeFilters });

      // Act
      await service.updateStream(name, { ...loaded, outputFormat: 'opentelemetry1.0' }, loaded);

      // Assert
      expect(cloudwatchMock.commandCalls(PutMetricStreamCommand)[0]?.args[0].input).toEqual({
        Name: name,
        FirehoseArn: FIREHOSE_ARN,
        RoleArn: ROLE_ARN,
        OutputFormat: 'opentelemetry1.0',
        IncludeFilters: includeFilters,
        IncludeLinkedAccountsMetrics: true,
        StatisticsConfigurations: stored.StatisticsConfigurations,
      });
    });

    it('should refuse another filter mode when the namespaces changed elsewhere', async () => {
      // Arrange
      cloudwatchMock
        .on(GetMetricStreamCommand)
        .resolves({ ...stored, IncludeFilters: [{ Namespace: 'AWS/SQS' }] });

      // Act
      const save = service.updateStream(name, { ...loaded, filterMode: 'exclude' }, loaded);

      // Assert
      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(cloudwatchMock.commandCalls(PutMetricStreamCommand)).toHaveLength(0);
    });

    it.each([
      [
        'another role when the delivery stream',
        { role: { roleArn: `${ROLE_ARN}-mine` } },
        { FirehoseArn: `${FIREHOSE_ARN}-elsewhere` },
      ],
      [
        'another format when the statistics',
        { outputFormat: 'opentelemetry1.0' as const },
        { StatisticsConfigurations: [] },
      ],
    ])('should refuse %s changed elsewhere', async (_label, changes, elsewhere) => {
      // Arrange
      cloudwatchMock.on(GetMetricStreamCommand).resolves({ ...stored, ...elsewhere });

      // Act
      const save = service.updateStream(name, { ...loaded, ...changes }, loaded);

      // Assert
      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(cloudwatchMock.commandCalls(PutMetricStreamCommand)).toHaveLength(0);
    });

    it('should refuse a save when the namespaces changed on both sides', async () => {
      // Arrange
      cloudwatchMock
        .on(GetMetricStreamCommand)
        .resolves({ ...stored, IncludeFilters: [{ Namespace: 'AWS/SQS' }] });
      const edited = {
        ...loaded,
        filterMode: 'exclude' as const,
        filters: [{ namespace: 'AWS/EC2', metricNames: [] }],
      };

      // Act
      const save = service.updateStream(name, edited, loaded);

      // Assert
      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(cloudwatchMock.commandCalls(PutMetricStreamCommand)).toHaveLength(0);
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
    await service.setTags('all-metrics', { tags: { env: 'dev' } });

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
