import {
  CloudWatchLogsClient,
  DeleteLogGroupCommand,
  PutLogEventsCommand,
  PutLogGroupDeletionProtectionCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { QueryResult, QuerySummary } from './insights-service.js';
import type {
  FilteredLogEvent,
  LogEvent,
  LogGroupDetail,
  LogGroupSummary,
  LogStreamSummary,
} from './logs-service.js';

const GROUP_PREFIX = '/lc-logs/';
const NAME_PREFIX = 'lc-logs';
const STREAM_NAME = '2026/11/14/[$LATEST]abc';
const SECOND_STREAM_NAME = 'second';
const EVENT_SPACING_MS = 1000;
const HTTP_NO_CONTENT = 204;
const QUERY_POLL_ATTEMPTS = 40;
const QUERY_POLL_INTERVAL_MS = 250;
const QUERY_WINDOW_MS = 60 * 60 * 1000;
const RUNNING_STATUSES = new Set(['Scheduled', 'Running']);

const app = liveApp();
const createdGroupNames: string[] = [];

// Events are written straight to the emulator, as a Lambda function would; Playground only reads
const config = loadConfig();
const getSeedClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'cloudwatch-logs-live-seed',
  (baseConfig) => new CloudWatchLogsClient(baseConfig),
);

function groupPath(name: string): string {
  return `/api/cloudwatch/log-groups/${encodeURIComponent(name)}`;
}

function streamPath(groupName: string, streamName: string): string {
  return `${groupPath(groupName)}/streams/${encodeURIComponent(streamName)}`;
}

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function createGroup(body: Record<string, unknown>): Promise<string> {
  const name = `${GROUP_PREFIX}${uniqueName(NAME_PREFIX)}`;
  const response = await sendJson('/api/cloudwatch/log-groups', 'POST', { name, ...body });
  expect(response.status).toBe(201);
  createdGroupNames.push(name);
  return name;
}

async function getGroup(name: string): Promise<LogGroupDetail> {
  const response = await app.request(groupPath(name));
  expect(response.status).toBe(200);
  return ((await response.json()) as { logGroup: LogGroupDetail }).logGroup;
}

async function createStream(groupName: string, streamName: string): Promise<void> {
  const response = await sendJson(`${groupPath(groupName)}/streams`, 'POST', { name: streamName });
  expect(response.status).toBe(201);
}

async function putEvents(groupName: string, streamName: string, messages: string[]) {
  const start = Date.now() - messages.length * EVENT_SPACING_MS;
  await getSeedClient().send(
    new PutLogEventsCommand({
      logGroupName: groupName,
      logStreamName: streamName,
      logEvents: messages.map((message, index) => ({
        timestamp: start + index * EVENT_SPACING_MS,
        message,
      })),
    }),
  );
}

async function filterEvents(groupName: string, query: string): Promise<FilteredLogEvent[]> {
  const response = await app.request(`${groupPath(groupName)}/events?${query}`);
  expect(response.status).toBe(200);
  return ((await response.json()) as { events: FilteredLogEvent[] }).events;
}

async function startQuery(body: Record<string, unknown>): Promise<Response> {
  const now = Date.now();
  return sendJson('/api/cloudwatch/logs/queries', 'POST', {
    startTime: now - QUERY_WINDOW_MS,
    endTime: now + EVENT_SPACING_MS,
    ...body,
  });
}

/** Polls GetQueryResults, as the Log Analytics page does, until the query stops running. */
async function waitForQuery(queryId: string): Promise<QueryResult> {
  for (let attempt = 0; attempt < QUERY_POLL_ATTEMPTS; attempt += 1) {
    const response = await app.request(`/api/cloudwatch/logs/queries/${queryId}`);
    expect(response.status).toBe(200);
    const { query } = (await response.json()) as { query: QueryResult };
    if (!RUNNING_STATUSES.has(query.status)) return query;
    await new Promise((resolve) => setTimeout(resolve, QUERY_POLL_INTERVAL_MS));
  }
  throw new Error(`Query ${queryId} did not finish`);
}

afterAll(async () => {
  for (const name of createdGroupNames) {
    // Protection must be off first, or the delete is refused
    await getSeedClient()
      .send(
        new PutLogGroupDeletionProtectionCommand({
          logGroupIdentifier: name,
          deletionProtectionEnabled: false,
        }),
      )
      .catch(() => undefined);
    await getSeedClient()
      .send(new DeleteLogGroupCommand({ logGroupName: name }))
      .catch(() => undefined);
  }
});

describeLive('CloudWatch Logs against the emulator', () => {
  it('should create a log group with retention and tags and show it in the list', async () => {
    // Arrange
    const name = await createGroup({ retentionInDays: 7, tags: { team: 'logs' } });

    // Act
    const group = await getGroup(name);
    const listResponse = await app.request('/api/cloudwatch/log-groups');
    const { logGroups } = (await listResponse.json()) as { logGroups: LogGroupSummary[] };

    // Assert
    expect(group).toMatchObject({
      name,
      retentionInDays: 7,
      logGroupClass: 'STANDARD',
      deletionProtection: false,
      tags: { team: 'logs' },
    });
    expect(group.arn).toBe(`arn:aws:logs:us-east-1:000000000000:log-group:${name}:*`);
    expect(logGroups.map((listed) => listed.name)).toContain(name);
  });

  it('should answer 409 when a log group with the name exists', async () => {
    // Arrange
    const name = await createGroup({});

    // Act
    const response = await sendJson('/api/cloudwatch/log-groups', 'POST', { name });

    // Assert
    expect(response.status).toBe(409);
  });

  it('should list streams and read and filter their events', async () => {
    // Arrange
    const name = await createGroup({});
    await createStream(name, STREAM_NAME);
    await createStream(name, SECOND_STREAM_NAME);
    await putEvents(name, STREAM_NAME, [
      'START RequestId: 1 Version: $LATEST',
      JSON.stringify({ level: 'ERROR', msg: 'boom' }),
      'END RequestId: 1',
    ]);
    await putEvents(name, SECOND_STREAM_NAME, ['ERROR in the second stream']);

    // Act
    const streamsResponse = await app.request(`${groupPath(name)}/streams`);
    const { logStreams } = (await streamsResponse.json()) as { logStreams: LogStreamSummary[] };
    const eventsResponse = await app.request(
      `${streamPath(name, STREAM_NAME)}/events?startFromHead=true&limit=2`,
    );
    const eventsPage = (await eventsResponse.json()) as {
      events: LogEvent[];
      nextForwardToken: string;
    };
    const termMatches = await filterEvents(name, 'filterPattern=ERROR');
    const jsonMatches = await filterEvents(
      name,
      `filterPattern=${encodeURIComponent('{ $.level = "ERROR" }')}`,
    );
    const oneStream = await filterEvents(name, `logStreamName=${encodeURIComponent(STREAM_NAME)}`);

    // Assert
    expect(logStreams.map((stream) => stream.name).sort()).toEqual([
      STREAM_NAME,
      SECOND_STREAM_NAME,
    ]);
    expect(eventsPage.events.map((event) => event.message)).toEqual([
      'START RequestId: 1 Version: $LATEST',
      JSON.stringify({ level: 'ERROR', msg: 'boom' }),
    ]);
    expect(eventsPage.nextForwardToken).toBeTruthy();
    expect(termMatches.map((event) => event.logStreamName).sort()).toEqual([
      STREAM_NAME,
      SECOND_STREAM_NAME,
    ]);
    expect(jsonMatches).toHaveLength(1);
    expect(jsonMatches[0]?.logStreamName).toBe(STREAM_NAME);
    expect(oneStream).toHaveLength(3);
  });

  it('should run a Logs Insights query over a log group and list it in the history', async () => {
    // Arrange
    const name = await createGroup({});
    await createStream(name, STREAM_NAME);
    await putEvents(name, STREAM_NAME, [
      'plain line',
      JSON.stringify({ level: 'ERROR', msg: 'boom' }),
      JSON.stringify({ level: 'INFO', msg: 'ok' }),
    ]);

    // Act
    const started = await startQuery({
      logGroupNames: [name],
      queryString: 'filter level = "ERROR" | fields @timestamp, msg, @message',
    });
    const { queryId } = (await started.json()) as { queryId: string };
    const result = await waitForQuery(queryId);
    const historyResponse = await app.request('/api/cloudwatch/logs/queries');
    const { queries } = (await historyResponse.json()) as { queries: QuerySummary[] };

    // Assert
    expect(started.status).toBe(201);
    expect(result.status).toBe('Complete');
    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({ msg: 'boom' });
    expect(result.fields).not.toContain('@ptr');
    expect(result.statistics?.recordsMatched).toBe(1);
    expect(queries.find((query) => query.id === queryId)).toMatchObject({
      status: 'Complete',
      logGroupName: name,
    });
  });

  it('should answer 400 with the emulator message for a malformed query', async () => {
    // Arrange
    const name = await createGroup({});

    // Act
    const response = await startQuery({
      logGroupNames: [name],
      queryString: 'fields @message | |',
    });

    // Assert
    expect(response.status).toBe(400);
    const { error } = (await response.json()) as { error: { code: string; message: string } };
    expect(error.code).toBe('MalformedQueryException');
    expect(error.message).toMatch(/unexpected symbol/);
  });

  it('should change the retention and set it back to never expire', async () => {
    // Arrange
    const name = await createGroup({});

    // Act
    const setResponse = await sendJson(`${groupPath(name)}/retention`, 'PUT', {
      retentionInDays: 30,
    });
    const afterSet = await getGroup(name);
    const clearResponse = await sendJson(`${groupPath(name)}/retention`, 'PUT', {
      retentionInDays: null,
    });
    const afterClear = await getGroup(name);

    // Assert
    expect(setResponse.status).toBe(HTTP_NO_CONTENT);
    expect(afterSet.retentionInDays).toBe(30);
    expect(clearResponse.status).toBe(HTTP_NO_CONTENT);
    expect(afterClear.retentionInDays).toBeNull();
  });

  it('should keep the events of a Delivery log group for 2 days and refuse another period', async () => {
    // Arrange
    const name = await createGroup({ logGroupClass: 'DELIVERY' });

    // Act
    const response = await sendJson(`${groupPath(name)}/retention`, 'PUT', { retentionInDays: 30 });

    // Assert
    expect(response.status).toBe(400);
    expect((await getGroup(name)).retentionInDays).toBe(2);
  });

  it('should replace the tags of a log group', async () => {
    // Arrange
    const name = await createGroup({ tags: { team: 'logs', env: 'dev' } });

    // Act
    const response = await sendJson(`${groupPath(name)}/tags`, 'PUT', { tags: { env: 'prod' } });
    const group = await getGroup(name);

    // Assert
    expect(response.status).toBe(HTTP_NO_CONTENT);
    expect(group.tags).toEqual({ env: 'prod' });
  });

  it('should refuse to delete a protected group until protection is turned off', async () => {
    // Arrange
    const name = await createGroup({ deletionProtection: true });

    // Act
    const refused = await app.request(groupPath(name), { method: 'DELETE' });
    const unprotect = await sendJson(`${groupPath(name)}/deletion-protection`, 'PUT', {
      enabled: false,
    });
    const deleted = await app.request(groupPath(name), { method: 'DELETE' });
    const afterDelete = await app.request(groupPath(name));

    // Assert
    expect(refused.status).toBe(400);
    expect(unprotect.status).toBe(HTTP_NO_CONTENT);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(afterDelete.status).toBe(404);
  });

  it('should delete a stream and answer 404 for it afterwards', async () => {
    // Arrange
    const name = await createGroup({});
    await createStream(name, STREAM_NAME);

    // Act
    const deleted = await app.request(streamPath(name, STREAM_NAME), { method: 'DELETE' });
    const deletedAgain = await app.request(streamPath(name, STREAM_NAME), { method: 'DELETE' });
    const events = await app.request(`${streamPath(name, STREAM_NAME)}/events`);

    // Assert
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(deletedAgain.status).toBe(404);
    expect(events.status).toBe(404);
  });

  it('should answer 404 for a log group that does not exist', async () => {
    // Act
    const response = await app.request(groupPath(`${GROUP_PREFIX}${uniqueName('missing')}`));

    // Assert
    expect(response.status).toBe(404);
  });

  it('should count the log groups for the dashboard', async () => {
    // Arrange
    await createGroup({});

    // Act
    const response = await app.request('/api/services');
    const { services } = (await response.json()) as {
      services: { id: string; resourceLabel: string; resourceCount: number | null }[];
    };

    // Assert
    const cloudwatch = services.find((service) => service.id === 'cloudwatch');
    expect(cloudwatch?.resourceLabel).toBe('Log groups');
    expect(cloudwatch?.resourceCount).toBeGreaterThanOrEqual(1);
  });
});
