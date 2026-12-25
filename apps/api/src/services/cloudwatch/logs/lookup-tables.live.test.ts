import {
  CloudWatchLogsClient,
  CreateLogStreamCommand,
  PutLogEventsCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;
const HOUR_MS = 3_600_000;
const POLL_INTERVAL_MS = 300;
const MAX_POLLS = 30;

const app = liveApp();
const config = loadConfig();
const getLogsClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'cloudwatch-lookup-tables-live',
  (baseConfig) => new CloudWatchLogsClient(baseConfig),
);
const createdGroups: string[] = [];
const createdTables: string[] = [];

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/cloudwatch${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: (text ? JSON.parse(text) : null) as Record<string, unknown>,
  };
}

async function runQuery(group: string, queryString: string) {
  const endTime = Date.now() + 60_000;
  const started = await call('/logs/queries', 'POST', {
    queryString,
    logGroupNames: [group],
    startTime: endTime - HOUR_MS,
    endTime,
  });
  const queryId = started.body.queryId as string;
  for (let poll = 0; poll < MAX_POLLS; poll += 1) {
    const result = (await call(`/logs/queries/${queryId}`)).body.query as {
      status: string;
      records: Array<Record<string, string>>;
    };
    if (result.status !== 'Running' && result.status !== 'Scheduled') return result;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`The query ${queryId} did not finish`);
}

afterAll(async () => {
  for (const name of createdTables) await call(`/logs/lookup-tables/${name}`, 'DELETE');
  for (const name of createdGroups) {
    await call(`/log-groups/${encodeURIComponent(name)}`, 'DELETE');
  }
});

describeLive('Lookup tables against the emulator', () => {
  it('should create, read, replace and delete a lookup table that a query joins', async () => {
    // Arrange
    const name = uniqueName('lc_cw_lx_codes').replaceAll('-', '_');
    const group = `/lc-cw-lx/${uniqueName('lookup')}`;
    expect((await call('/log-groups', 'POST', { name: group })).status).toBe(HTTP_CREATED);
    createdGroups.push(group);
    const logStreamName = 'app';
    await getLogsClient().send(new CreateLogStreamCommand({ logGroupName: group, logStreamName }));
    await getLogsClient().send(
      new PutLogEventsCommand({
        logGroupName: group,
        logStreamName,
        logEvents: [{ timestamp: Date.now(), message: JSON.stringify({ code: 'c1' }) }],
      }),
    );

    // Act
    const created = await call('/logs/lookup-tables', 'POST', {
      name,
      description: 'Codes',
      tableBody: 'code,label\nc1,one\n',
    });
    createdTables.push(name);
    const duplicate = await call('/logs/lookup-tables', 'POST', {
      name,
      tableBody: 'code,label\n',
    });
    const listed = await call('/logs/lookup-tables');
    const joined = await runQuery(group, `fields code | lookup ${name} code OUTPUT label`);
    const updated = await call(`/logs/lookup-tables/${name}`, 'PUT', {
      description: 'Codes, renamed',
      tableBody: 'code,label\nc1,first\nc2,second\n',
    });
    const rejoined = await runQuery(group, `fields code | lookup ${name} code OUTPUT label`);
    const deleted = await call(`/logs/lookup-tables/${name}`, 'DELETE');
    const missing = await call(`/logs/lookup-tables/${name}`);

    // Assert
    expect(created.status).toBe(HTTP_CREATED);
    expect(created.body.lookupTable).toMatchObject({
      name,
      description: 'Codes',
      fields: ['code', 'label'],
      recordCount: 1,
      tableBody: 'code,label\nc1,one\n',
    });
    expect(duplicate.status).toBe(HTTP_CONFLICT);
    expect(listed.status).toBe(HTTP_OK);
    expect(listed.body.lookupTables).toEqual(
      expect.arrayContaining([expect.objectContaining({ name, recordCount: 1 })]),
    );
    expect(joined.records).toEqual([expect.objectContaining({ code: 'c1', label: 'one' })]);
    expect(updated.body.lookupTable).toMatchObject({
      description: 'Codes, renamed',
      recordCount: 2,
    });
    expect(rejoined.records).toEqual([expect.objectContaining({ code: 'c1', label: 'first' })]);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(missing.status).toBe(HTTP_NOT_FOUND);
  });

  it('should keep content that changed elsewhere, and refuse to replace it', async () => {
    // Arrange
    const name = uniqueName('lc_eve_codes').replaceAll('-', '_');
    const loaded = { description: 'Codes', tableBody: 'code\nc1\n' };
    const changedBody = 'code\nadded elsewhere\n';
    await call('/logs/lookup-tables', 'POST', { name, ...loaded });
    createdTables.push(name);
    await call(`/logs/lookup-tables/${name}`, 'PUT', { ...loaded, tableBody: changedBody });

    // Act
    const described = await call(`/logs/lookup-tables/${name}`, 'PUT', {
      ...loaded,
      description: 'Error codes',
      loaded,
    });
    const refused = await call(`/logs/lookup-tables/${name}`, 'PUT', {
      ...loaded,
      tableBody: 'code\nmine\n',
      loaded,
    });

    // Assert
    expect(described.body.lookupTable).toMatchObject({
      description: 'Error codes',
      tableBody: changedBody,
    });
    expect(refused.status).toBe(HTTP_CONFLICT);
  });
});
