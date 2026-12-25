import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  type MockApiResponse,
  renderApp,
} from '../../../test/test-utils';
import { eventbridgePaths } from '../eventbridge-paths';
import { EVENTBRIDGE_API_PATH } from '../eventbridge-test-data';
import { SECRET_AGAIN_TEXT } from './connection-form-model';
import type { ApiDestinationDetail, ConnectionDetail } from './integration-types';

const CONNECTIONS_API_PATH = `${EVENTBRIDGE_API_PATH}/connections`;
const DESTINATIONS_API_PATH = `${EVENTBRIDGE_API_PATH}/api-destinations`;
const ARN_PREFIX = 'arn:aws:events:us-east-1:000000000000';
const NO_PARAMETERS = { headers: [], queryStrings: [], bodies: [] };

function createConnection(changes: Partial<ConnectionDetail> = {}): ConnectionDetail {
  const name = changes.name ?? 'orders-key';
  return {
    name,
    arn: `${ARN_PREFIX}:connection/${name}/0f1e2d3c`,
    state: 'AUTHORIZED',
    stateReason: null,
    authorizationType: 'API_KEY',
    createdAt: '2026-12-18T08:00:00.000Z',
    modifiedAt: '2026-12-18T08:00:00.000Z',
    lastAuthorizedAt: '2026-12-18T08:00:00.000Z',
    description: 'Orders API',
    secretArn: null,
    kmsKeyIdentifier: null,
    apiKeyName: 'x-api-key',
    username: null,
    oauth: null,
    invocationParameters: {
      ...NO_PARAMETERS,
      headers: [{ key: 'x-team', value: 'orders', isSecret: false }],
      queryStrings: [{ key: 'token', value: null, isSecret: true }],
    },
    ...changes,
  };
}

function createDestination(changes: Partial<ApiDestinationDetail> = {}): ApiDestinationDetail {
  const name = changes.name ?? 'orders';
  return {
    name,
    arn: `${ARN_PREFIX}:api-destination/${name}/4b5a6978`,
    state: 'ACTIVE',
    connectionArn: ordersConnection.arn,
    connectionName: ordersConnection.name,
    endpoint: 'https://example.com/orders/*',
    httpMethod: 'POST',
    rateLimitPerSecond: null,
    createdAt: '2026-12-18T08:00:00.000Z',
    modifiedAt: '2026-12-18T08:00:00.000Z',
    description: null,
    ...changes,
  };
}

const ordersConnection = createConnection();
/** What a save of the connection sends back to compare: never the value of a secret. */
const storedAuthorization = {
  authorizationType: 'API_KEY',
  apiKeyName: 'x-api-key',
  username: null,
  oauth: null,
  invocationParameters: ordersConnection.invocationParameters,
};
const ordersDestination = createDestination();
const NEW_CONNECTION_ARN = `${ARN_PREFIX}:connection/new-key/5e6f7a8b`;

function mockIntegrationApi(extraRoutes: Record<string, MockApiResponse> = {}) {
  return mockApi({
    [`GET ${CONNECTIONS_API_PATH}`]: { body: { connections: [ordersConnection] } },
    [`POST ${CONNECTIONS_API_PATH}`]: { status: 201, body: { arn: NEW_CONNECTION_ARN } },
    [`GET ${CONNECTIONS_API_PATH}/orders-key`]: { body: { connection: ordersConnection } },
    [`PUT ${CONNECTIONS_API_PATH}/orders-key`]: { body: { arn: ordersConnection.arn } },
    [`POST ${CONNECTIONS_API_PATH}/orders-key/deauthorize`]: { status: 204 },
    [`GET ${DESTINATIONS_API_PATH}`]: { body: { apiDestinations: [ordersDestination] } },
    [`POST ${DESTINATIONS_API_PATH}`]: { status: 201, body: { arn: ordersDestination.arn } },
    [`GET ${DESTINATIONS_API_PATH}/orders`]: { body: { apiDestination: ordersDestination } },
    ...extraRoutes,
  });
}

describe('connections', () => {
  it('should list the connections with their status and authorization type', async () => {
    mockIntegrationApi();

    renderApp(eventbridgePaths.connections);

    const row = (await screen.findByRole('link', { name: 'orders-key' })).closest('tr');
    const cells = within(row as HTMLElement);
    expect(cells.getByText('Authorized')).toBeInTheDocument();
    expect(cells.getByText('API Key')).toBeInTheDocument();
  });

  it('should create an API key connection with a header parameter', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockIntegrationApi();
    renderApp(eventbridgePaths.createConnection);
    await user.type(await screen.findByPlaceholderText('Enter connection name'), 'new-key');
    await user.type(screen.getByRole('textbox', { name: 'API key name' }), 'x-api-key');
    await user.type(screen.getByLabelText('Value'), 'secret-key');
    await user.click(screen.getByRole('button', { name: 'Add parameter' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Invocation Http Parameters: key 1' }),
      'x-team',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Invocation Http Parameters: value 1' }),
      'orders',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create connection' }));

    // Assert
    await screen.findByText('Connection new-key was created successfully.');
    expect(getRequestBodies(fetchMock, 'POST', CONNECTIONS_API_PATH)).toEqual([
      {
        name: 'new-key',
        authorization: {
          type: 'API_KEY',
          apiKeyName: 'x-api-key',
          apiKeyValue: 'secret-key',
          invocationParameters: {
            ...NO_PARAMETERS,
            headers: [{ key: 'x-team', value: 'orders', isSecret: false }],
          },
        },
      },
    ]);
  });

  it('should keep the authorization when an edit changes only the description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockIntegrationApi();
    renderApp(eventbridgePaths.editConnection('orders-key'));
    await user.clear(await screen.findByRole('textbox', { name: /Description/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Connection orders-key was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', `${CONNECTIONS_API_PATH}/orders-key`)).toEqual([
      { loaded: { description: 'Orders API', authorization: storedAuthorization } },
    ]);
  });

  it('should save nothing when nothing was changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockIntegrationApi();
    renderApp(eventbridgePaths.editConnection('orders-key'));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('button', { name: 'Deauthorize' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${CONNECTIONS_API_PATH}/orders-key`)).toEqual([]);
  });

  it('should keep the typed secrets when the authorization was changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const path = `${CONNECTIONS_API_PATH}/orders-key`;
    const before = createConnection({ invocationParameters: NO_PARAMETERS });
    const after = createConnection({
      description: 'Elsewhere',
      invocationParameters: {
        ...NO_PARAMETERS,
        headers: [{ key: 'x-team', value: 'orders', isSecret: false }],
      },
    });
    const fetchMock = mockApi(
      changedElsewhere({
        read: `GET ${path}`,
        save: `PUT ${path}`,
        before: { connection: before },
        after: { connection: after },
        saved: { status: 200, body: { arn: after.arn } },
      }),
    );
    renderApp(eventbridgePaths.editConnection('orders-key'));
    await user.type(await screen.findByLabelText('Value'), 'typed');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('The connection changed since you opened this page');
    expect(screen.getByLabelText('Value')).toHaveValue('typed');
    expect(screen.getByText('Invocation Http Parameters: Header x-team: orders')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('Connection orders-key was saved.');
    const [, second] = getRequestBodies(fetchMock, 'PUT', path);
    expect(second).toEqual({
      description: 'Elsewhere',
      authorization: {
        type: 'API_KEY',
        apiKeyName: 'x-api-key',
        apiKeyValue: 'typed',
        invocationParameters: NO_PARAMETERS,
      },
      loaded: {
        description: 'Elsewhere',
        authorization: { ...storedAuthorization, invocationParameters: after.invocationParameters },
      },
    });
  });

  it('should ask for every secret again when an edit changes the authorization', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockIntegrationApi();
    renderApp(eventbridgePaths.editConnection('orders-key'));
    await user.type(await screen.findByRole('textbox', { name: 'API key name' }), '-2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(SECRET_AGAIN_TEXT)).toBeInTheDocument();
    expect(screen.getByText(`token: ${SECRET_AGAIN_TEXT}`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${CONNECTIONS_API_PATH}/orders-key`)).toEqual([]);
  });

  it('should hide secret values and deauthorize the connection from its page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockIntegrationApi();
    renderApp(eventbridgePaths.connection('orders-key'));
    const tokenRow = (await screen.findByText('token')).closest('tr');
    expect(within(tokenRow as HTMLElement).getByText('Secret')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'orders' })).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Deauthorize' }));
    await user.type(screen.getByPlaceholderText('confirm'), 'confirm');
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Deauthorize' }),
    );

    // Assert
    await screen.findByText('Connection orders-key is being deauthorized.');
    expect(
      getRequestBodies(fetchMock, 'POST', `${CONNECTIONS_API_PATH}/orders-key/deauthorize`),
    ).toHaveLength(1);
  });

  it('should show in the dialog why a connection could not be deauthorized', async () => {
    // Arrange
    const user = userEvent.setup();
    mockIntegrationApi({
      [`POST ${CONNECTIONS_API_PATH}/orders-key/deauthorize`]: {
        status: 409,
        body: errorBody('ConcurrentModificationException', 'The connection is being changed.'),
      },
    });
    renderApp(eventbridgePaths.connection('orders-key'));
    await user.click(await screen.findByRole('button', { name: 'Deauthorize' }));
    await user.type(screen.getByPlaceholderText('confirm'), 'confirm');

    // Act
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Deauthorize' }),
    );

    // Assert
    await expectErrorInDialog('Deauthorize orders-key?', {
      header: 'Failed to deauthorize connection orders-key',
      message: 'The connection is being changed.',
    });
  });
});

describe('API destinations', () => {
  it('should list the API destinations with their endpoint and connection', async () => {
    mockIntegrationApi();

    renderApp(eventbridgePaths.apiDestinations);

    const row = (await screen.findByRole('link', { name: 'orders' })).closest('tr');
    const cells = within(row as HTMLElement);
    expect(cells.getByText('https://example.com/orders/*')).toBeInTheDocument();
    expect(cells.getByRole('link', { name: 'orders-key' })).toBeInTheDocument();
  });

  it('should create the new connection first and send events through it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockIntegrationApi();
    renderApp(eventbridgePaths.createApiDestination);
    await user.type(await screen.findByPlaceholderText('Enter API destination name'), 'orders');
    await user.type(
      screen.getByPlaceholderText('https://example.com/orders/*'),
      'https://example.com/orders/*',
    );
    await user.type(screen.getByRole('spinbutton'), '10');
    await user.click(screen.getByRole('radio', { name: 'Create a new connection' }));
    await user.type(screen.getByPlaceholderText('Enter connection name'), 'new-key');
    await user.click(screen.getByRole('radio', { name: /Basic \(Username\/Password\)/ }));
    await user.type(screen.getByRole('textbox', { name: 'Username' }), 'orders');
    await user.type(screen.getByLabelText('Password'), 'secret');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create API destination' }));

    // Assert
    await screen.findByText('API destination orders was created successfully.');
    expect(getRequestBodies(fetchMock, 'POST', CONNECTIONS_API_PATH)).toEqual([
      {
        name: 'new-key',
        authorization: {
          type: 'BASIC',
          username: 'orders',
          password: 'secret',
          invocationParameters: NO_PARAMETERS,
        },
      },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', DESTINATIONS_API_PATH)).toEqual([
      {
        name: 'orders',
        connectionArn: NEW_CONNECTION_ARN,
        endpoint: 'https://example.com/orders/*',
        httpMethod: 'POST',
        rateLimitPerSecond: 10,
      },
    ]);
  });

  it('should send the default rate limit when an edit empties the field', async () => {
    // Arrange
    const user = userEvent.setup();
    const limited = createDestination({ rateLimitPerSecond: 10 });
    const fetchMock = mockApi({
      [`GET ${CONNECTIONS_API_PATH}`]: { body: { connections: [ordersConnection] } },
      [`GET ${DESTINATIONS_API_PATH}/orders`]: { body: { apiDestination: limited } },
      [`PUT ${DESTINATIONS_API_PATH}/orders`]: { body: { arn: limited.arn } },
    });
    renderApp(eventbridgePaths.editApiDestination('orders'));
    const rateLimit = await screen.findByRole('spinbutton', {
      name: /Invocation rate limit per second/,
    });
    await waitFor(() => expect(rateLimit).toHaveValue(10));

    // Act
    await user.clear(rateLimit);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${DESTINATIONS_API_PATH}/orders`)).toEqual([
        {
          connectionArn: ordersConnection.arn,
          endpoint: 'https://example.com/orders/*',
          httpMethod: 'POST',
          rateLimitPerSecond: 300,
          loaded: {
            connectionArn: ordersConnection.arn,
            endpoint: 'https://example.com/orders/*',
            httpMethod: 'POST',
            rateLimitPerSecond: 10,
          },
        },
      ]),
    );
  });

  it('should save the endpoint with its method as the form shows them after a change elsewhere', async () => {
    // Arrange: the user picks another method, somebody else another endpoint
    const user = userEvent.setup();
    const path = `${DESTINATIONS_API_PATH}/orders`;
    const after = createDestination({
      description: 'Elsewhere',
      endpoint: 'https://example.com/elsewhere',
    });
    const fetchMock = mockApi({
      [`GET ${CONNECTIONS_API_PATH}`]: { body: { connections: [ordersConnection] } },
      ...changedElsewhere({
        read: `GET ${path}`,
        save: `PUT ${path}`,
        before: { apiDestination: ordersDestination },
        after: { apiDestination: after },
        saved: { status: 200, body: { arn: after.arn } },
      }),
    });
    renderApp(eventbridgePaths.editApiDestination('orders'));
    await user.click(await screen.findByRole('button', { name: /^HTTP method/ }));
    await user.click(await screen.findByRole('option', { name: 'PUT' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Act
    await screen.findByText('The API destination changed since you opened this page');
    expect(
      screen.getByText('API destination endpoint: https://example.com/elsewhere'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('API destination orders was saved.');
    expect(getRequestBodies(fetchMock, 'PUT', path)[1]).toEqual({
      description: 'Elsewhere',
      connectionArn: ordersConnection.arn,
      endpoint: 'https://example.com/orders/*',
      httpMethod: 'PUT',
      rateLimitPerSecond: 300,
      loaded: {
        description: 'Elsewhere',
        connectionArn: ordersConnection.arn,
        endpoint: 'https://example.com/elsewhere',
        httpMethod: 'POST',
        rateLimitPerSecond: 300,
      },
    });
  });

  it('should create a new connection once when the save is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const newConnection = createConnection({ name: 'new-key', arn: NEW_CONNECTION_ARN });
    const path = `${DESTINATIONS_API_PATH}/orders`;
    const fetchMock = mockApi({
      [`GET ${CONNECTIONS_API_PATH}`]: { body: { connections: [ordersConnection, newConnection] } },
      [`POST ${CONNECTIONS_API_PATH}`]: { status: 201, body: { arn: NEW_CONNECTION_ARN } },
      ...changedElsewhere({
        read: `GET ${path}`,
        save: `PUT ${path}`,
        before: { apiDestination: ordersDestination },
        after: { apiDestination: createDestination({ httpMethod: 'GET' }) },
        saved: { status: 200, body: { arn: ordersDestination.arn } },
      }),
    });
    renderApp(eventbridgePaths.editApiDestination('orders'));
    await user.click(await screen.findByRole('radio', { name: 'Create a new connection' }));
    await user.type(screen.getByPlaceholderText('Enter connection name'), 'new-key');
    await user.click(screen.getByRole('radio', { name: /Basic \(Username\/Password\)/ }));
    await user.type(screen.getByRole('textbox', { name: 'Username' }), 'orders');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('The API destination changed since you opened this page');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('API destination orders was saved.');
    expect(getRequestBodies(fetchMock, 'POST', CONNECTIONS_API_PATH)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'PUT', path)[1]).toMatchObject({
      connectionArn: NEW_CONNECTION_ARN,
      httpMethod: 'POST',
    });
  });

  it('should refuse an endpoint that is not https', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockIntegrationApi();
    renderApp(eventbridgePaths.createApiDestination);
    await user.type(await screen.findByPlaceholderText('Enter API destination name'), 'orders');
    await user.type(
      screen.getByPlaceholderText('https://example.com/orders/*'),
      'http://example.com',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create API destination' }));

    // Assert
    expect(await screen.findByText('Enter an https:// URL.')).toBeInTheDocument();
    expect(screen.getByText('Choose a connection.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DESTINATIONS_API_PATH)).toEqual([]);
  });
});
