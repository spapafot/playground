import { CloudWatchLogsClient, CreateLogGroupCommand } from '@aws-sdk/client-cloudwatch-logs';
import { DescribeTableCommand, DynamoDBClient, ListTablesCommand } from '@aws-sdk/client-dynamodb';
import {
  CreatePipeCommand,
  DescribePipeCommand,
  ListPipesCommand,
  PipesClient,
  TagResourceCommand,
  UntagResourceCommand,
  UpdatePipeCommand,
} from '@aws-sdk/client-pipes';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_ID, createTestContext, REGION } from '../eventbridge-test-context.js';
import { createPipeRoutes } from './routes.js';

const QUEUE_ARN = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`;
const BUS_ARN = `arn:aws:events:${REGION}:${ACCOUNT_ID}:event-bus/default`;
const FUNCTION_ARN = `arn:aws:lambda:${REGION}:${ACCOUNT_ID}:function:enrich`;
const STREAM_ARN = `arn:aws:dynamodb:${REGION}:${ACCOUNT_ID}:table/orders/stream/1`;
const ROLE_ARN = `arn:aws:iam::${ACCOUNT_ID}:role/pipes`;
const PIPE_ARN = `arn:aws:pipes:${REGION}:${ACCOUNT_ID}:pipe/orders`;

const SETTINGS = {
  source: { batchSize: 5, batchingWindowInSeconds: 1 },
  target: { arn: BUS_ARN, event: { source: 'my.orders', detailType: '$.body.type' } },
  roleArn: ROLE_ARN,
};
const PIPE = { name: 'orders', sourceArn: QUEUE_ARN, ...SETTINGS };
const STREAM = {
  startingPosition: 'TRIM_HORIZON',
  maximumRecordAgeInSeconds: -1,
  maximumRetryAttempts: 3,
  parallelizationFactor: 1,
  splitsFailedBatches: false,
};

const pipesMock = mockClient(PipesClient);
const logsMock = mockClient(CloudWatchLogsClient);
const dynamodbMock = mockClient(DynamoDBClient);
const routes = createPipeRoutes(createTestContext());
routes.onError((error) => Response.json({ error: error.name }, { status: 409 }));

function send(method: string, path: string, body?: unknown) {
  return routes.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  pipesMock.reset();
  logsMock.reset();
  dynamodbMock.reset();
  pipesMock.on(CreatePipeCommand).resolves({ Arn: PIPE_ARN });
  pipesMock.on(UpdatePipeCommand).resolves({ Arn: PIPE_ARN });
});

describe('POST /pipes', () => {
  it('should send the parameters of the source and the target only', async () => {
    const response = await send('POST', '/pipes', PIPE);

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ arn: PIPE_ARN });
    expect(pipesMock.commandCalls(CreatePipeCommand)[0]?.args[0].input).toMatchObject({
      Name: 'orders',
      DesiredState: 'RUNNING',
      Source: QUEUE_ARN,
      SourceParameters: {
        SqsQueueParameters: { BatchSize: 5, MaximumBatchingWindowInSeconds: 1 },
        DynamoDBStreamParameters: undefined,
      },
      Target: BUS_ARN,
      TargetParameters: {
        EventBridgeEventBusParameters: { Source: 'my.orders', DetailType: '$.body.type' },
      },
      LogConfiguration: { Level: 'OFF' },
    });
  });

  it('should create the log group a pipe logs to, or use the one that exists', async () => {
    logsMock
      .on(CreateLogGroupCommand)
      .rejects(Object.assign(new Error('exists'), { name: 'ResourceAlreadyExistsException' }));

    const response = await send('POST', '/pipes', {
      ...PIPE,
      logging: { level: 'ERROR', includesExecutionData: false, logGroupName: '/pipes/orders' },
    });

    expect(response.status).toBe(201);
    expect(pipesMock.commandCalls(CreatePipeCommand)[0]?.args[0].input.LogConfiguration).toEqual({
      Level: 'ERROR',
      IncludeExecutionData: [],
      CloudwatchLogsLogDestination: {
        LogGroupArn: `arn:aws:logs:${REGION}:${ACCOUNT_ID}:log-group:/pipes/orders`,
      },
    });
  });

  it('should send where a stream starts', async () => {
    await send('POST', '/pipes', {
      ...PIPE,
      sourceArn: STREAM_ARN,
      source: { ...SETTINGS.source, stream: STREAM },
    });

    expect(
      pipesMock.commandCalls(CreatePipeCommand)[0]?.args[0].input.SourceParameters,
    ).toMatchObject({
      SqsQueueParameters: undefined,
      DynamoDBStreamParameters: {
        BatchSize: 5,
        StartingPosition: 'TRIM_HORIZON',
        MaximumRetryAttempts: 3,
      },
    });
  });

  it.each([
    ['a source Pipes cannot read', { sourceArn: BUS_ARN }],
    ['a stream without a starting position', { sourceArn: STREAM_ARN }],
    ['a FIFO queue target without a group', { target: { arn: `${QUEUE_ARN}.fifo` } }],
    [
      'a Kinesis target without a partition key',
      { target: { arn: `arn:aws:kinesis:${REGION}:${ACCOUNT_ID}:stream/orders` } },
    ],
  ])('should refuse %s', async (_reason, changes) => {
    const response = await send('POST', '/pipes', { ...PIPE, ...changes });

    expect(response.status).toBe(400);
    expect(pipesMock.commandCalls(CreatePipeCommand)).toHaveLength(0);
  });
});

describe('PUT /pipes/:name', () => {
  it('should empty the settings that are left out, because UpdatePipe keeps them', async () => {
    pipesMock.on(DescribePipeCommand).resolves({ Source: QUEUE_ARN, Target: BUS_ARN });

    await send('PUT', '/pipes/orders', SETTINGS);

    expect(pipesMock.commandCalls(UpdatePipeCommand)[0]?.args[0].input).toMatchObject({
      Description: '',
      SourceParameters: { FilterCriteria: { Filters: [] } },
      Enrichment: '',
      EnrichmentParameters: { InputTemplate: '' },
      LogConfiguration: { Level: 'OFF' },
      KmsKeyIdentifier: '',
    });
  });

  it('should keep the event bus parameters Playground has no field for', async () => {
    pipesMock.on(DescribePipeCommand).resolves({
      Source: QUEUE_ARN,
      Target: BUS_ARN,
      TargetParameters: { EventBridgeEventBusParameters: { Time: '$.time', Source: 'old' } },
    });

    await send('PUT', '/pipes/orders', SETTINGS);

    expect(
      pipesMock.commandCalls(UpdatePipeCommand)[0]?.args[0].input.TargetParameters,
    ).toMatchObject({
      EventBridgeEventBusParameters: { Time: '$.time', Source: 'my.orders' },
    });
  });
});

describe('PUT /pipes/:name since the pipe was opened', () => {
  const S3_DESTINATION = { BucketName: 'logs', BucketOwner: ACCOUNT_ID, Prefix: 'pipes/' };
  const STORED = {
    Source: QUEUE_ARN,
    SourceParameters: {
      FilterCriteria: { Filters: [{ Pattern: '{"a":[1]}' }] },
      SqsQueueParameters: { BatchSize: 5, MaximumBatchingWindowInSeconds: 30 },
    },
    Target: BUS_ARN,
    TargetParameters: {
      EventBridgeEventBusParameters: { Source: 'my.orders', DetailType: 'Elsewhere' },
    },
    RoleArn: `${ROLE_ARN}-elsewhere`,
    LogConfiguration: { Level: 'ERROR' as const, S3LogDestination: S3_DESTINATION },
  };

  /** What the settings of the form say. */
  const OPENED = {
    RoleArn: ROLE_ARN,
    TargetParameters: {
      EventBridgeEventBusParameters: { Source: 'my.orders', DetailType: '$.body.type' },
    },
  };

  it('should send only the changed settings, on top of the stored ones', async () => {
    // Arrange: the enrichment, the filter, the target and the role changed meanwhile
    pipesMock.on(DescribePipeCommand).resolves({ ...STORED, Enrichment: FUNCTION_ARN });

    // Act
    const response = await send('PUT', '/pipes/orders', {
      ...SETTINGS,
      description: 'Mine',
      source: { ...SETTINGS.source, batchSize: 7 },
      loaded: { ...SETTINGS, source: { batchSize: 5, batchingWindowInSeconds: 30 }, filters: [] },
    });

    // Assert
    expect(response.status).toBe(200);
    expect(pipesMock.commandCalls(UpdatePipeCommand)[0]?.args[0].input).toEqual({
      Name: 'orders',
      Description: 'Mine',
      RoleArn: `${ROLE_ARN}-elsewhere`,
      SourceParameters: {
        SqsQueueParameters: { BatchSize: 7, MaximumBatchingWindowInSeconds: 1 },
      },
    });
  });

  it.each([
    ['filters that were changed elsewhere', { filters: ['{"a":[2]}'] }, {}],
    [
      'other logs than the ones that were switched on elsewhere',
      { logging: { level: 'INFO', includesExecutionData: false, logGroupName: '/mine' } },
      {},
    ],
    [
      'settings for a target that is another one by now',
      { target: { ...SETTINGS.target, arn: BUS_ARN, inputTemplate: '<$.body>' } },
      { Target: `${BUS_ARN}-two` },
    ],
    [
      'an input template that was changed elsewhere',
      { target: { ...SETTINGS.target, inputTemplate: '<$.body>' } },
      { TargetParameters: { ...STORED.TargetParameters, InputTemplate: '<$.elsewhere>' } },
    ],
    [
      'another target when the input template of the old one was changed elsewhere',
      { target: { arn: `${QUEUE_ARN}-two` } },
      { TargetParameters: { ...OPENED.TargetParameters, InputTemplate: '<$.elsewhere>' } },
    ],
    [
      'another target when the role was changed elsewhere',
      { target: { arn: `${QUEUE_ARN}-two` } },
      { TargetParameters: OPENED.TargetParameters },
    ],
    [
      'an input template of the target when an enrichment was added elsewhere',
      { target: { ...SETTINGS.target, inputTemplate: '<$.body>' } },
      { ...OPENED, Enrichment: FUNCTION_ARN },
    ],
    [
      'a batch size when the batching window was changed elsewhere',
      { source: { ...SETTINGS.source, batchSize: 100 } },
      {},
    ],
  ])('should refuse %s', async (_case, edited, stored) => {
    // Arrange
    pipesMock.on(DescribePipeCommand).resolves({ ...STORED, ...stored });
    const loaded = { ...SETTINGS, filters: [] };

    // Act
    const response = await send('PUT', '/pipes/orders', { ...loaded, ...edited, loaded });

    // Assert
    expect(await response.json()).toEqual({ error: 'ChangedSinceOpened' });
    expect(pipesMock.commandCalls(UpdatePipeCommand)).toHaveLength(0);
  });

  it('should keep the bucket of the logs and make no log group for them', async () => {
    // Arrange
    pipesMock.on(DescribePipeCommand).resolves(STORED);
    const loaded = {
      ...SETTINGS,
      filters: [],
      logging: { level: 'ERROR', includesExecutionData: false },
    };

    // Act
    await send('PUT', '/pipes/orders', {
      ...loaded,
      logging: { level: 'INFO', includesExecutionData: false },
      loaded,
    });

    // Assert
    expect(pipesMock.commandCalls(UpdatePipeCommand)[0]?.args[0].input.LogConfiguration).toEqual({
      Level: 'INFO',
      IncludeExecutionData: [],
      S3LogDestination: S3_DESTINATION,
    });
    expect(logsMock.calls()).toHaveLength(0);
  });
});

describe('GET /pipes', () => {
  it('should list the pipes that read from one source', async () => {
    pipesMock.on(ListPipesCommand).resolves({
      Pipes: [
        {
          Name: 'orders',
          Arn: PIPE_ARN,
          CurrentState: 'RUNNING',
          Source: QUEUE_ARN,
          Enrichment: FUNCTION_ARN,
          Target: BUS_ARN,
        },
      ],
    });

    const response = await routes.request(`/pipes?source=${encodeURIComponent(QUEUE_ARN)}`);

    expect(await response.json()).toMatchObject({
      pipes: [
        {
          name: 'orders',
          state: 'RUNNING',
          sourceKind: 'sqs',
          enrichmentArn: FUNCTION_ARN,
          targetKind: 'events',
        },
      ],
    });
    expect(pipesMock.commandCalls(ListPipesCommand)[0]?.args[0].input.SourcePrefix).toBe(QUEUE_ARN);
  });
});

describe('PUT /pipes/:name/tags', () => {
  it('should remove and set only the tags that changed', async () => {
    pipesMock.on(DescribePipeCommand).resolves({ Arn: PIPE_ARN, Tags: { a: '1', b: '2' } });

    const response = await send('PUT', '/pipes/orders/tags', { tags: { b: '2', c: '3' } });

    expect(response.status).toBe(204);
    expect(pipesMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.tagKeys).toEqual(['a']);
    expect(pipesMock.commandCalls(TagResourceCommand)[0]?.args[0].input.tags).toEqual({ c: '3' });
  });
});

describe('GET /table-streams', () => {
  it('should list only the tables whose stream is on', async () => {
    dynamodbMock.on(ListTablesCommand).resolves({ TableNames: ['orders', 'users'] });
    dynamodbMock
      .on(DescribeTableCommand, { TableName: 'orders' })
      .resolves({
        Table: { LatestStreamArn: STREAM_ARN, StreamSpecification: { StreamEnabled: true } },
      })
      // A stream that was turned off keeps its ARN for a day
      .on(DescribeTableCommand, { TableName: 'users' })
      .resolves({ Table: { LatestStreamArn: 'arn:old' } });

    const response = await routes.request('/table-streams');

    expect(await response.json()).toEqual({
      tableStreams: [{ tableName: 'orders', streamArn: STREAM_ARN }],
    });
  });
});
