import {
  AddPermissionCommand,
  CreateFunctionUrlConfigCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import { createLiveLambdaHelpers, LAMBDA_LIVE_TEST_TIMEOUT_MS } from '../../../test/live-lambda.js';
import { createEventBridgeLiveHelpers } from '../eventbridge-live-helpers.js';
import type { ApiDestinationDetail } from './api-destination-service.js';
import type { ConnectionDetail } from './connection-service.js';

const POLL_INTERVAL_MS = 250;
const POLL_ATTEMPTS = 40;
const API_KEY_HEADER = 'x-api-key';
const API_KEY_VALUE = 'live-test-key';
const NO_PARAMETERS = { headers: [], queryStrings: [], bodies: [] };

describeLive('Connections and API destinations against the live emulator', () => {
  const app = liveApp();
  const live = createEventBridgeLiveHelpers(app);
  const lambdaHelpers = createLiveLambdaHelpers(app);
  const name = uniqueName('lc-evt-api');
  const connectionPath = `/api/eventbridge/connections/${name}`;
  const destinationPath = `/api/eventbridge/api-destinations/${name}`;
  const rulePath = `/api/eventbridge/buses/default/rules/${name}`;
  // The function has a role of its own name
  const roleName = `${name}-events`;
  const config = loadConfig();
  const getLambdaClient = new ClientFactory(config, new EmulatorConnection(config)).provider(
    'live-api-destination-lambda',
    (base) => new LambdaClient(base),
  );

  const getConnection = async () =>
    (await live.sendJson<{ connection: ConnectionDetail }>('GET', connectionPath)).connection;

  async function waitForConnection(state: string): Promise<ConnectionDetail> {
    for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
      const connection = await getConnection();
      if (connection.state === state) return connection;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    throw new Error(`Connection ${name} never reached ${state}.`);
  }

  /** The emulator calls only endpoints that it serves itself, such as a function URL. */
  async function createPublicFunctionUrl(functionName: string): Promise<string> {
    const lambda = getLambdaClient();
    const { FunctionUrl: url } = await lambda.send(
      new CreateFunctionUrlConfigCommand({ FunctionName: functionName, AuthType: 'NONE' }),
    );
    await lambda.send(
      new AddPermissionCommand({
        FunctionName: functionName,
        StatementId: 'url',
        Action: 'lambda:InvokeFunctionUrl',
        Principal: '*',
        FunctionUrlAuthType: 'NONE',
      }),
    );
    await lambda.send(
      new AddPermissionCommand({
        FunctionName: functionName,
        StatementId: 'url-invoke',
        Action: 'lambda:InvokeFunction',
        Principal: '*',
        InvokedViaFunctionUrl: true,
      }),
    );
    return url ?? '';
  }

  async function sendEvent(marker: string): Promise<void> {
    await live.sendJson('POST', '/api/eventbridge/events', {
      entries: [
        {
          eventBusName: 'default',
          source: name,
          detailType: 'Test',
          detail: JSON.stringify({ marker }),
        },
      ],
    });
  }

  beforeAll(async () => {
    await lambdaHelpers.createLoggingFunction(name);
    const url = await createPublicFunctionUrl(name);
    await live.sendJson(
      'POST',
      '/api/eventbridge/connections',
      {
        name,
        description: 'Orders API',
        authorization: {
          type: 'API_KEY',
          apiKeyName: API_KEY_HEADER,
          apiKeyValue: API_KEY_VALUE,
          invocationParameters: {
            ...NO_PARAMETERS,
            headers: [{ key: 'x-team', value: 'orders', isSecret: false }],
          },
        },
      },
      201,
    );
    const { connection } = await live.sendJson<{ connection: ConnectionDetail }>(
      'GET',
      connectionPath,
    );
    const { arn: destinationArn } = await live.sendJson<{ arn: string }>(
      'POST',
      '/api/eventbridge/api-destinations',
      { name, connectionArn: connection.arn, endpoint: `${url}*`, httpMethod: 'POST' },
      201,
    );
    const roleArn = await live.createRole(roleName, 'events', { targetArns: [destinationArn] });
    await live.sendJson(
      'POST',
      '/api/eventbridge/buses/default/rules',
      {
        name,
        state: 'ENABLED',
        eventPattern: JSON.stringify({ source: [name] }),
        targets: [
          {
            arn: destinationArn,
            roleArn,
            http: { pathParameters: ['orders'], headers: {}, queryStrings: { page: '1' } },
          },
        ],
      },
      201,
    );
  }, LAMBDA_LIVE_TEST_TIMEOUT_MS);

  afterAll(async () => {
    await live.send('DELETE', rulePath);
    await live.send('DELETE', destinationPath);
    await live.send('DELETE', connectionPath);
    await live.deleteRole(roleName);
    await lambdaHelpers.deleteLoggingFunction(name);
  }, LAMBDA_LIVE_TEST_TIMEOUT_MS);

  it('should list the connection and the destination with their settings', async () => {
    // Act
    const { connections } = await live.sendJson<{ connections: ConnectionDetail[] }>(
      'GET',
      '/api/eventbridge/connections',
    );
    const { apiDestination } = await live.sendJson<{ apiDestination: ApiDestinationDetail }>(
      'GET',
      destinationPath,
    );

    // Assert
    expect(connections.find((connection) => connection.name === name)).toMatchObject({
      state: 'AUTHORIZED',
      authorizationType: 'API_KEY',
    });
    expect(await getConnection()).toMatchObject({
      apiKeyName: API_KEY_HEADER,
      description: 'Orders API',
      invocationParameters: { headers: [{ key: 'x-team', value: 'orders', isSecret: false }] },
    });
    expect(apiDestination).toMatchObject({
      connectionName: name,
      httpMethod: 'POST',
      state: 'ACTIVE',
    });
  });

  it(
    'should call the endpoint with the key, the parameters and the path of the target',
    async () => {
      // Act
      await sendEvent('first');

      // Assert
      expect(await lambdaHelpers.waitForLogMessage(name, 'first')).toBe(true);
      expect(await lambdaHelpers.waitForLogMessage(name, API_KEY_VALUE)).toBe(true);
      expect(await lambdaHelpers.waitForLogMessage(name, '"rawPath":"/orders"')).toBe(true);
      expect(await lambdaHelpers.waitForLogMessage(name, '"rawQueryString":"page=1"')).toBe(true);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should keep the key when an update changes only the description',
    async () => {
      // Act
      await live.sendJson('PUT', connectionPath, { description: '' });
      await sendEvent('second');

      // Assert
      expect((await getConnection()).description).toBeNull();
      expect(await lambdaHelpers.waitForLogMessage(name, 'second')).toBe(true);
      const keyCount = await countLogMessages(API_KEY_VALUE);
      expect(keyCount).toBe(2);
    },
    LAMBDA_LIVE_TEST_TIMEOUT_MS,
  );

  it('should remove the authorization of a deauthorized connection', async () => {
    // Act
    await live.send('POST', `${connectionPath}/deauthorize`);

    // Assert
    const connection = await waitForConnection('DEAUTHORIZED');
    expect(connection.apiKeyName).toBeNull();
    expect(connection.stateReason).not.toBeNull();
  });

  async function countLogMessages(text: string): Promise<number> {
    const { events } = await live.sendJson<{ events: Array<{ message: string }> }>(
      'GET',
      `/api/cloudwatch/log-groups/${encodeURIComponent(`/aws/lambda/${name}`)}/events`,
    );
    return events.filter((event) => event.message.includes(text)).length;
  }
});
