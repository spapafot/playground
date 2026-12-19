import { gunzipSync } from 'node:zlib';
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
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_CREATED = 201;
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const DELIVERY_POLL_ATTEMPTS = 40;
const DELIVERY_POLL_INTERVAL_MS = 250;
const ACCOUNT = '000000000000';

const app = liveApp();
const lambda = createLiveLambdaHelpers(app);
const config = loadConfig();
const getLogsClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'cloudwatch-subscription-live',
  (baseConfig) => new CloudWatchLogsClient(baseConfig),
);
const createdGroups: string[] = [];
const createdFunctions: string[] = [];

type Json = Record<string, unknown>;

async function call(path: string, method = 'GET', body?: unknown) {
  const response = await app.request(`/api/cloudwatch${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as Json };
}

function groupPath(name: string): string {
  return `/log-groups/${encodeURIComponent(name)}`;
}

async function createGroup(): Promise<string> {
  const name = `/lc-cw-lx/${uniqueName('group')}`;
  expect((await call('/log-groups', 'POST', { name })).status).toBe(HTTP_CREATED);
  createdGroups.push(name);
  return name;
}

async function writeEvents(group: string, messages: string[]): Promise<void> {
  const logStreamName = uniqueName('stream');
  await getLogsClient().send(new CreateLogStreamCommand({ logGroupName: group, logStreamName }));
  const timestamp = Date.now();
  await getLogsClient().send(
    new PutLogEventsCommand({
      logGroupName: group,
      logStreamName,
      logEvents: messages.map((message) => ({ timestamp, message })),
    }),
  );
}

/** The log messages the function got: it logs each event, whose awslogs data is gzipped JSON. */
async function deliveredMessages(functionName: string): Promise<string[]> {
  const path = `${groupPath(`/aws/lambda/${functionName}`)}/events`;
  for (let attempt = 0; attempt < DELIVERY_POLL_ATTEMPTS; attempt += 1) {
    const response = await call(path);
    const events = (response.body?.events ?? []) as Array<{ message: string }>;
    const messages = events.flatMap((event) => {
      const start = event.message.indexOf('{"awslogs"');
      if (start < 0) return [];
      const payload = JSON.parse(event.message.slice(start)) as { awslogs: { data: string } };
      const data = JSON.parse(gunzipSync(Buffer.from(payload.awslogs.data, 'base64')).toString());
      return (data.logEvents as Array<{ message: string }>).map((logEvent) => logEvent.message);
    });
    if (messages.length > 0) return messages;
    await new Promise((resolve) => setTimeout(resolve, DELIVERY_POLL_INTERVAL_MS));
  }
  return [];
}

afterAll(async () => {
  for (const name of createdFunctions) await lambda.deleteLoggingFunction(name);
  for (const name of createdGroups) await call(groupPath(name), 'DELETE');
}, LAMBDA_LIVE_TEST_TIMEOUT_MS);

describeLive('Subscription filter edits against the emulator', () => {
  it(
    'should edit a Lambda subscription filter in place and deliver with the new pattern',
    async () => {
      // Arrange
      const group = await createGroup();
      const functionName = uniqueName('lc-cw-lx-fn');
      const functionArn = await lambda.createLoggingFunction(functionName);
      createdFunctions.push(functionName);
      const filters = `${groupPath(group)}/subscription-filters`;
      const destination = { type: 'lambda', functionArn };
      const created = await call(filters, 'POST', {
        name: 'ship',
        filterPattern: 'ERROR',
        destination,
      });

      // Act
      const edited = await call(`${filters}/ship`, 'PUT', { filterPattern: 'WARN', destination });
      const missing = await call(`${filters}/other`, 'PUT', { filterPattern: '', destination });
      await writeEvents(group, ['ERROR one', 'WARN two']);
      const delivered = await deliveredMessages(functionName);

      // Assert
      expect(created.status).toBe(HTTP_CREATED);
      expect(edited.status).toBe(HTTP_OK);
      expect(edited.body.subscriptionFilter).toMatchObject({
        name: 'ship',
        filterPattern: 'WARN',
        destinationArn: functionArn,
        creationTime: (created.body.subscriptionFilter as Json).creationTime,
      });
      expect(missing.status).toBe(HTTP_NOT_FOUND);
      expect(delivered).toEqual(['WARN two']);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it.each([
    ['kinesis', `arn:aws:kinesis:us-east-1:${ACCOUNT}:stream/lc-cw-lx-missing`, /Kinesis stream/],
    [
      'firehose',
      `arn:aws:firehose:us-east-1:${ACCOUNT}:deliverystream/lc-cw-lx-missing`,
      /Firehose stream/,
    ],
  ])(
    'should refuse a %s stream that does not exist and keep no new role',
    async (type, streamArn, message) => {
      // Arrange
      const group = await createGroup();
      const roleName = uniqueName('lc-cw-lx-role');

      // Act
      const refused = await call(`${groupPath(group)}/subscription-filters`, 'POST', {
        name: 'ship',
        filterPattern: '',
        destination: { type, streamArn, role: { newRoleName: roleName } },
      });
      const roles = await call('/service-roles');

      // Assert
      expect(refused.status).toBe(HTTP_BAD_REQUEST);
      expect(JSON.stringify(refused.body)).toMatch(message);
      expect(JSON.stringify(roles.body)).not.toContain(roleName);
      expect(
        (await call(`${groupPath(group)}/subscription-filters`)).body.subscriptionFilters,
      ).toEqual([]);
    },
  );
});
