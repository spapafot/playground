import {
  CloudWatchClient,
  DeleteMetricDataQueryDefinitionCommand,
  GetMetricDataQueryDefinitionCommand,
  ListMetricDataQueryDefinitionsCommand,
  PutMetricDataQueryDefinitionCommand,
} from '@aws-sdk/client-cloudwatch';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createMetricQueriesService } from './metric-queries-service.js';

const QUERY_ID = '05728d1e-ab40-4f52-ab26-07061c754d91';
const UPDATED_AT = new Date('2026-12-18T20:33:17.125Z');

const cloudwatchMock = mockClient(CloudWatchClient);
const service = createMetricQueriesService(() => new CloudWatchClient({ region: 'us-east-1' }));

function notFound(): Error {
  const error = new Error('UnknownError');
  error.name = 'ResourceNotFoundException';
  return error;
}

const storedDefinition = {
  Id: QUERY_ID,
  Arn: `arn:aws:cloudwatch:us-east-1:000000000000:metric-query-definition/${QUERY_ID}`,
  Path: 'team/latency',
  Expression: 'SELECT AVG(Latency) FROM "orders"',
  Type: 'SQL' as const,
  CreatedAt: UPDATED_AT,
  UpdatedAt: UPDATED_AT,
};

describe('metric queries service', () => {
  beforeEach(() => {
    cloudwatchMock.reset();
  });

  it('should list the saved queries sorted by path', async () => {
    // Arrange
    cloudwatchMock.on(ListMetricDataQueryDefinitionsCommand).resolves({
      Items: [
        { Id: 'b', Path: 'team/z', Type: 'SQL', UpdatedAt: UPDATED_AT },
        { Id: 'a', Path: 'team/a', Type: 'PROMQL' },
      ],
    });

    // Act
    const queries = await service.listQueries();

    // Assert
    expect(queries).toEqual([
      { id: 'a', path: 'team/a', type: 'PROMQL', updatedAt: null },
      { id: 'b', path: 'team/z', type: 'SQL', updatedAt: UPDATED_AT.toISOString() },
    ]);
  });

  it('should create a query and answer it as stored', async () => {
    // Arrange
    cloudwatchMock.on(PutMetricDataQueryDefinitionCommand).resolves({ Id: QUERY_ID });
    cloudwatchMock.on(GetMetricDataQueryDefinitionCommand).resolves(storedDefinition);

    // Act
    const query = await service.createQuery({
      path: 'team/latency',
      expression: storedDefinition.Expression,
      type: 'SQL',
    });

    // Assert
    expect(
      cloudwatchMock.commandCalls(PutMetricDataQueryDefinitionCommand)[0]?.args[0].input,
    ).toEqual({ Path: 'team/latency', Expression: storedDefinition.Expression, Type: 'SQL' });
    expect(query).toMatchObject({ id: QUERY_ID, path: 'team/latency', type: 'SQL' });
  });

  it('should answer 404 in its own words for a missing query', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricDataQueryDefinitionCommand).rejects(notFound());

    // Act
    const result = service.getQuery('missing');

    // Assert
    await expect(result).rejects.toMatchObject({
      message: 'The saved query missing does not exist.',
      $metadata: { httpStatusCode: 404 },
    });
  });

  it('should update an existing query by its id', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricDataQueryDefinitionCommand).resolves(storedDefinition);
    cloudwatchMock.on(PutMetricDataQueryDefinitionCommand).resolves({ Id: QUERY_ID });

    // Act
    await service.updateQuery(QUERY_ID, {
      path: 'team/renamed',
      expression: 'm1',
      type: 'METRIC_MATH',
    });

    // Assert
    expect(
      cloudwatchMock.commandCalls(PutMetricDataQueryDefinitionCommand)[0]?.args[0].input,
    ).toEqual({ Id: QUERY_ID, Path: 'team/renamed', Expression: 'm1', Type: 'METRIC_MATH' });
  });

  it('should refuse to replace an expression that was saved elsewhere', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricDataQueryDefinitionCommand).resolves({
      ...storedDefinition,
      Path: 'team/latency',
      Expression: 'SELECT MAX(Latency) FROM "Orders"',
      Type: 'SQL',
    });
    const loaded = {
      path: 'team/latency',
      expression: 'SELECT AVG(Latency) FROM "Orders"',
      type: 'SQL' as const,
    };

    // Act
    const save = service.updateQuery(QUERY_ID, { ...loaded, expression: 'SELECT mine' }, loaded);

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(cloudwatchMock.commandCalls(PutMetricDataQueryDefinitionCommand)).toHaveLength(0);
  });

  it('should keep an expression that was saved elsewhere when a query is renamed', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricDataQueryDefinitionCommand).resolves({
      ...storedDefinition,
      Path: 'team/latency',
      Expression: 'SELECT MAX(Latency) FROM "Orders"',
      Type: 'SQL',
    });
    cloudwatchMock.on(PutMetricDataQueryDefinitionCommand).resolves({ Id: QUERY_ID });
    const loaded = {
      path: 'team/latency',
      expression: 'SELECT AVG(Latency) FROM "Orders"',
      type: 'SQL' as const,
    };

    // Act
    await service.updateQuery(QUERY_ID, { ...loaded, path: 'team/renamed' }, loaded);

    // Assert
    expect(
      cloudwatchMock.commandCalls(PutMetricDataQueryDefinitionCommand)[0]?.args[0].input,
    ).toEqual({
      Id: QUERY_ID,
      Path: 'team/renamed',
      Expression: 'SELECT MAX(Latency) FROM "Orders"',
      Type: 'SQL',
    });
  });

  it('should not update or delete a query that does not exist', async () => {
    // Arrange
    cloudwatchMock.on(GetMetricDataQueryDefinitionCommand).rejects(notFound());

    // Act
    const update = service.updateQuery('missing', { path: 'a', expression: 'b', type: 'SQL' });
    const deletion = service.deleteQuery('missing');

    // Assert
    await expect(update).rejects.toMatchObject({ $metadata: { httpStatusCode: 404 } });
    await expect(deletion).rejects.toMatchObject({ $metadata: { httpStatusCode: 404 } });
    expect(cloudwatchMock.commandCalls(PutMetricDataQueryDefinitionCommand)).toHaveLength(0);
    expect(cloudwatchMock.commandCalls(DeleteMetricDataQueryDefinitionCommand)).toHaveLength(0);
  });
});
