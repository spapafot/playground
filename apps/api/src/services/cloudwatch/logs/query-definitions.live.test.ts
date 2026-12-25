import {
  CloudWatchLogsClient,
  DescribeQueryDefinitionsCommand,
  PutQueryDefinitionCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { SavedQuery } from './query-definitions-service.js';

const HTTP_NO_CONTENT = 204;
const BASE_PATH = '/api/cloudwatch/logs/query-definitions';

const app = liveApp();
const config = loadConfig();
const getLogsClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'cloudwatch-query-definitions-live',
  (baseConfig) => new CloudWatchLogsClient(baseConfig),
);
const createdIds: string[] = [];

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function listSavedQueries(): Promise<SavedQuery[]> {
  const response = await app.request(BASE_PATH);
  return ((await response.json()) as { queryDefinitions: SavedQuery[] }).queryDefinitions;
}

afterAll(async () => {
  await Promise.all(
    createdIds.map((id) => app.request(`${BASE_PATH}/${id}`, { method: 'DELETE' })),
  );
});

describeLive('Saved queries against the emulator', () => {
  it('should create, rename, list and delete a saved query in a folder', async () => {
    // Arrange
    const name = `${uniqueName('lc-cw-li')}/errors`;
    const body = { name, queryString: 'fields @timestamp, @message | limit 5', logGroupNames: [] };

    // Act
    const created = await sendJson(BASE_PATH, 'POST', body);
    const { queryDefinition } = (await created.json()) as { queryDefinition: SavedQuery };
    createdIds.push(queryDefinition.id);
    const renamed = await sendJson(`${BASE_PATH}/${queryDefinition.id}`, 'PUT', {
      ...body,
      name: `${name}-renamed`,
    });
    const listed = (await listSavedQueries()).find((query) => query.id === queryDefinition.id);
    const deleted = await app.request(`${BASE_PATH}/${queryDefinition.id}`, { method: 'DELETE' });
    const deletedAgain = await app.request(`${BASE_PATH}/${queryDefinition.id}`, {
      method: 'DELETE',
    });

    // Assert
    expect(created.status).toBe(201);
    expect(renamed.status).toBe(HTTP_NO_CONTENT);
    expect(listed).toMatchObject({ name: `${name}-renamed`, queryString: body.queryString });
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(deletedAgain.status).toBe(404);
  });

  it('should keep what the console does not show when one field is saved', async () => {
    // Arrange
    const name = uniqueName('lc-eve-query');
    const stored = {
      name,
      queryString: 'fields @message | filter level = "ERROR"',
      queryLanguage: 'CWLI' as const,
      parameters: [{ name: 'level', defaultValue: 'ERROR', description: 'The log level' }],
      logGroupNames: [],
    };
    const { queryDefinitionId = '' } = await getLogsClient().send(
      new PutQueryDefinitionCommand(stored),
    );
    createdIds.push(queryDefinitionId);
    const loaded = { name, queryString: stored.queryString, logGroupNames: [] };

    // Act
    const saved = await sendJson(`${BASE_PATH}/${queryDefinitionId}`, 'PUT', {
      ...loaded,
      queryString: 'fields @timestamp',
      loaded,
    });

    // Assert
    expect(saved.status).toBe(HTTP_NO_CONTENT);
    const { queryDefinitions = [] } = await getLogsClient().send(
      new DescribeQueryDefinitionsCommand({ queryDefinitionNamePrefix: name }),
    );
    expect(queryDefinitions[0]).toMatchObject({ ...stored, queryString: 'fields @timestamp' });
  });

  it('should refuse a second saved query with a taken name', async () => {
    // Arrange
    const name = uniqueName('lc-cw-li-taken');
    const body = { name, queryString: 'fields @message', logGroupNames: [] };
    const first = await sendJson(BASE_PATH, 'POST', body);
    createdIds.push(((await first.json()) as { queryDefinition: SavedQuery }).queryDefinition.id);

    // Act
    const second = await sendJson(BASE_PATH, 'POST', body);

    // Assert
    expect(second.status).toBe(409);
    expect(await second.json()).toMatchObject({
      error: { message: `A saved query named ${name} already exists.` },
    });
  });
});
