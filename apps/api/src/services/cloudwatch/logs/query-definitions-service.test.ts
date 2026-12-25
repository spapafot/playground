import {
  CloudWatchLogsClient,
  DeleteQueryDefinitionCommand,
  DescribeQueryDefinitionsCommand,
  PutQueryDefinitionCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createQueryDefinitionsService } from './query-definitions-service.js';

const QUERY_ID = '00000000-0000-4000-8000-000000000002';
const LAST_MODIFIED = 1_797_622_708_003;
const input = {
  name: 'team/errors',
  queryString: 'fields @timestamp | filter level = "ERROR"',
  logGroupNames: ['orders'],
};

const logsMock = mockClient(CloudWatchLogsClient);
const service = createQueryDefinitionsService(
  () => new CloudWatchLogsClient({ region: 'us-east-1' }),
);

function serviceError(name: string, message: string): Error {
  return Object.assign(new Error(message), { name });
}

beforeEach(() => {
  logsMock.reset();
});

describe('query definitions service', () => {
  it('should list every page of saved queries sorted by name', async () => {
    // Arrange
    logsMock
      .on(DescribeQueryDefinitionsCommand)
      .resolvesOnce({
        queryDefinitions: [
          { queryDefinitionId: 'b', name: 'z-last', queryString: 'q', lastModified: LAST_MODIFIED },
        ],
        nextToken: 'next',
      })
      .resolvesOnce({ queryDefinitions: [{ queryDefinitionId: 'a', name: 'a-first' }] });

    // Act
    const savedQueries = await service.listSavedQueries();

    // Assert
    expect(savedQueries).toEqual([
      { id: 'a', name: 'a-first', queryString: '', logGroupNames: [], lastModified: null },
      {
        id: 'b',
        name: 'z-last',
        queryString: 'q',
        logGroupNames: [],
        lastModified: new Date(LAST_MODIFIED).toISOString(),
      },
    ]);
  });

  it('should create a saved query without an ID and answer the new ID', async () => {
    // Arrange
    logsMock.on(PutQueryDefinitionCommand).resolves({ queryDefinitionId: QUERY_ID });

    // Act
    const savedQuery = await service.createSavedQuery(input);

    // Assert
    expect(savedQuery).toMatchObject({ id: QUERY_ID, ...input });
    expect(logsMock.commandCalls(PutQueryDefinitionCommand)[0]?.args[0].input).toEqual({
      queryDefinitionId: undefined,
      ...input,
    });
  });

  it('should answer 409 when the name is taken', async () => {
    // Arrange
    logsMock
      .on(PutQueryDefinitionCommand)
      .rejects(
        serviceError(
          'InvalidParameterException',
          'A query with this name [team/errors] already exists.',
        ),
      );

    // Act
    const result = service.createSavedQuery(input);

    // Assert
    await expect(result).rejects.toMatchObject({
      message: 'A saved query named team/errors already exists.',
      $metadata: { httpStatusCode: 409 },
    });
  });

  it('should answer 404 when updating an ID that does not exist', async () => {
    // Arrange
    logsMock.on(DescribeQueryDefinitionsCommand).resolves({ queryDefinitions: [] });

    // Act
    const result = service.updateSavedQuery(QUERY_ID, input);

    // Assert
    await expect(result).rejects.toMatchObject({ $metadata: { httpStatusCode: 404 } });
    expect(logsMock.commandCalls(PutQueryDefinitionCommand)).toHaveLength(0);
  });

  it('should answer 404 when the query is deleted during an update', async () => {
    // Arrange
    logsMock
      .on(DescribeQueryDefinitionsCommand)
      .resolves({ queryDefinitions: [{ queryDefinitionId: QUERY_ID, name: 'errors' }] });
    logsMock
      .on(PutQueryDefinitionCommand)
      .rejects(serviceError('ResourceNotFoundException', 'Query definition id is invalid.'));

    // Act
    const result = service.updateSavedQuery(QUERY_ID, input);

    // Assert
    await expect(result).rejects.toMatchObject({ $metadata: { httpStatusCode: 404 } });
  });

  it('should save only the edited fields and keep the language and the parameters', async () => {
    // Arrange
    const parameters = [{ name: 'level', defaultValue: 'ERROR' }];
    logsMock.on(DescribeQueryDefinitionsCommand).resolves({
      queryDefinitions: [
        {
          queryDefinitionId: QUERY_ID,
          name: 'renamed-elsewhere',
          queryString: input.queryString,
          logGroupNames: ['orders', 'added-elsewhere'],
          queryLanguage: 'CWLI',
          parameters,
        },
      ],
    });
    logsMock.on(PutQueryDefinitionCommand).resolves({ queryDefinitionId: QUERY_ID });

    // Act
    await service.updateSavedQuery(
      QUERY_ID,
      { ...input, queryString: 'fields @message', logGroupNames: ['orders', 'mine'] },
      input,
    );

    // Assert
    expect(logsMock.commandCalls(PutQueryDefinitionCommand)[0]?.args[0].input).toEqual({
      queryDefinitionId: QUERY_ID,
      name: 'renamed-elsewhere',
      queryString: 'fields @message',
      logGroupNames: ['orders', 'added-elsewhere', 'mine'],
      queryLanguage: 'CWLI',
      parameters,
    });
  });

  it('should refuse to replace a query text that was changed elsewhere', async () => {
    // Arrange
    logsMock.on(DescribeQueryDefinitionsCommand).resolves({
      queryDefinitions: [
        { ...input, queryDefinitionId: QUERY_ID, queryString: 'fields @elsewhere' },
      ],
    });

    // Act
    const save = service.updateSavedQuery(QUERY_ID, { ...input, queryString: 'mine' }, input);

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(logsMock.commandCalls(PutQueryDefinitionCommand)).toHaveLength(0);
  });

  it('should answer 404 when deleting a saved query that does not exist', async () => {
    // Arrange
    logsMock
      .on(DeleteQueryDefinitionCommand)
      .rejects(serviceError('ResourceNotFoundException', 'Query definition id is invalid.'));

    // Act
    const result = service.deleteSavedQuery(QUERY_ID);

    // Assert
    await expect(result).rejects.toMatchObject({
      message: `The saved query ${QUERY_ID} does not exist.`,
      $metadata: { httpStatusCode: 404 },
    });
  });
});
