import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  refuseOnceAsChanged,
  renderApp,
} from '../../../test/test-utils';
import { FUNCTION_ARN, lambdaFunctionOptions } from '../apigateway-test-data';
import { WEBSOCKET_ACCESS_LOG_FORMATS } from '../http-logging/access-log-model';
import type {
  WebSocketApiDetail,
  WebSocketAuthorizer,
  WebSocketModel,
  WebSocketRoute,
  WebSocketStage,
} from './websocket-types';

const API_ID = 'ws01chat02';
const API_PATH = `/api/apigateway/websocket-apis/${API_ID}`;
const PAGE_PATH = `/apigateway/apis/websocket/${API_ID}`;
const chatApi: WebSocketApiDetail = {
  id: API_ID,
  name: 'chat',
  description: 'Chat rooms',
  routeSelectionExpression: '$request.body.action',
  apiKeySelectionExpression: '$request.header.x-api-key',
  apiEndpoint: 'wss://127.0.0.1:9301',
  ipAddressType: 'ipv4',
  createdDate: '2026-12-01T10:00:00.000Z',
};
const routes: WebSocketRoute[] = [
  {
    id: 'r1',
    routeKey: '$connect',
    integration: {
      id: 'i1',
      type: 'lambda',
      functionArn: FUNCTION_ARN,
      method: null,
      url: null,
      responseBody: null,
      templates: null,
    },
    twoWay: false,
    authorizationType: 'NONE',
    authorizerId: null,
    apiKeyRequired: false,
    modelSelectionExpression: null,
    requestModels: {},
  },
  {
    id: 'r2',
    routeKey: 'ping',
    integration: {
      id: 'i2',
      type: 'mock',
      functionArn: null,
      method: null,
      url: null,
      responseBody: '{"pong": true}',
      templates: null,
    },
    twoWay: true,
    authorizationType: 'NONE',
    authorizerId: null,
    apiKeyRequired: false,
    modelSelectionExpression: null,
    requestModels: { $default: 'Ping' },
  },
];
const tokenAuthorizer: WebSocketAuthorizer = {
  id: 'auth1',
  name: 'token',
  functionArn: FUNCTION_ARN,
  identitySources: ['route.request.querystring.token'],
};
const pingModel: WebSocketModel = {
  id: 'm1',
  name: 'Ping',
  description: 'A ping message',
  contentType: 'application/json',
  schema: '{"type":"object","required":["action"]}',
};
const stages: WebSocketStage[] = [
  {
    name: 'manual',
    description: null,
    autoDeploy: false,
    deploymentId: null,
    lastDeploymentStatusMessage: null,
    createdDate: null,
    lastUpdatedDate: null,
    url: 'wss://127.0.0.1:9301/manual',
    accessLog: null,
  },
  {
    name: 'production',
    description: null,
    autoDeploy: true,
    deploymentId: 'dep001',
    lastDeploymentStatusMessage: null,
    createdDate: null,
    lastUpdatedDate: null,
    url: 'wss://127.0.0.1:9301/production',
    accessLog: {
      destinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:chat-access',
      format: '$context.requestId $context.eventType',
    },
  },
];

function mockWebSocketApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [API_PATH]: { body: { api: chatApi } },
    [`${API_PATH}/routes`]: { body: { routes } },
    [`${API_PATH}/stages`]: { body: { stages } },
    [`${API_PATH}/authorizers`]: { body: { authorizers: [tokenAuthorizer] } },
    [`${API_PATH}/models`]: { body: { models: [pingModel] } },
    [`/api/apigateway/http-apis/${API_ID}/tags`]: { body: { tags: {} } },
    '/api/lambda/functions': { body: { functions: lambdaFunctionOptions } },
    ...overrides,
  });
}

describe('Create WebSocket API page', () => {
  it('should check the form, then create the API with its routes and stage', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      'POST /api/apigateway/websocket-apis': { status: 201, body: { api: chatApi } },
    });
    renderApp('/apigateway/apis/create/websocket');
    await user.click(await screen.findByRole('button', { name: 'Add custom route' }));
    await user.click(screen.getByRole('button', { name: 'Create API' }));
    expect(await screen.findByText('Enter an API name.')).toBeInTheDocument();
    expect(screen.getByText('Enter a route key.')).toBeInTheDocument();
    expect(screen.getByText('Choose a Lambda function or enter its ARN.')).toBeInTheDocument();

    // Act
    await user.type(screen.getByPlaceholderText('My WebSocket API'), 'chat');
    await user.type(screen.getByPlaceholderText('sendmessage'), 'ping');
    // The custom route comes first, so the first integration type belongs to it
    const [pingIntegrationType] = screen.getAllByRole('button', { name: /^Integration type/ });
    await user.click(pingIntegrationType as HTMLElement);
    await user.click(await screen.findByRole('option', { name: /Mock/ }));
    await user.click(screen.getByRole('checkbox', { name: /Send the integration's response/ }));
    await user.click(screen.getByRole('button', { name: 'Add $connect' }));
    await user.type(screen.getByRole('combobox', { name: /Lambda function/ }), 'orders-handler');
    await user.click(screen.getByRole('button', { name: 'Create API' }));

    // Assert
    expect(
      await screen.findByText(`Successfully created API chat (${API_ID}).`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', '/api/apigateway/websocket-apis')).toEqual([
      {
        name: 'chat',
        routeSelectionExpression: '$request.body.action',
        ipAddressType: 'ipv4',
        routes: [
          {
            routeKey: 'ping',
            integration: {
              type: 'mock',
              responseBody: '{"message": "Hello from a mock integration"}',
            },
            twoWay: true,
          },
          {
            routeKey: '$connect',
            integration: {
              type: 'lambda',
              functionArn: FUNCTION_ARN,
              grantPermission: true,
              templates: null,
            },
            twoWay: false,
          },
        ],
        stage: { name: 'production', autoDeploy: true },
      },
    ]);
  });

  it('should not offer a response for $connect, nor add it twice', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWebSocketApi();
    renderApp('/apigateway/apis/create/websocket');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add $connect' }));

    // Assert
    expect(screen.queryByRole('button', { name: 'Add $connect' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: /Send the integration's response/ }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Integration type/ }));
    expect(await screen.findByRole('option', { name: /^Lambda/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /^Mock/ })).not.toBeInTheDocument();
  });
});

describe('WebSocket API authorizers page', () => {
  it('should create a Lambda authorizer that reads a query string parameter', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      [`${API_PATH}/authorizers`]: { body: { authorizers: [] } },
      [`POST ${API_PATH}/authorizers`]: { status: 201, body: { authorizer: tokenAuthorizer } },
    });
    renderApp(`${PAGE_PATH}/authorizers`);
    await user.click(await screen.findByRole('button', { name: 'Create authorizer' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Create authorizer' }));
    await user.click(dialog.getByRole('button', { name: 'Create authorizer' }));
    expect(dialog.getByText('Enter an authorizer name.')).toBeInTheDocument();

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Name' }), 'token');
    await user.type(dialog.getByRole('combobox', { name: /Lambda function/ }), FUNCTION_ARN);
    await user.click(dialog.getByRole('button', { name: 'Create authorizer' }));

    // Assert
    expect(await screen.findByText('Successfully created authorizer token.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API_PATH}/authorizers`)).toEqual([
      {
        name: 'token',
        functionArn: FUNCTION_ARN,
        grantPermission: true,
        identitySources: ['route.request.querystring.token'],
      },
    ]);
  });

  it('should send a bare function name as the function ARN when creating and editing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      [`${API_PATH}/authorizers`]: { body: { authorizers: [tokenAuthorizer] } },
      [`POST ${API_PATH}/authorizers`]: { status: 201, body: { authorizer: tokenAuthorizer } },
      [`PUT ${API_PATH}/authorizers/auth1`]: { body: { authorizer: tokenAuthorizer } },
    });
    renderApp(`${PAGE_PATH}/authorizers`);
    await user.click(await screen.findByRole('button', { name: 'Create authorizer' }));
    const createDialog = within(await screen.findByRole('dialog', { name: 'Create authorizer' }));
    await user.type(createDialog.getByRole('textbox', { name: 'Name' }), 'session');
    await user.type(
      createDialog.getByRole('combobox', { name: /Lambda function/ }),
      'orders-handler',
    );

    // Act
    await user.click(createDialog.getByRole('button', { name: 'Create authorizer' }));
    expect(await screen.findByText('Successfully created authorizer session.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /token/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const editDialog = within(await screen.findByRole('dialog', { name: 'Edit authorizer' }));
    const functionInput = editDialog.getByRole('combobox', { name: /Lambda function/ });
    await user.clear(functionInput);
    await user.type(functionInput, 'orders-archive');
    await user.click(editDialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated authorizer token.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API_PATH}/authorizers`)).toEqual([
      expect.objectContaining({ name: 'session', functionArn: FUNCTION_ARN }),
    ]);
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/authorizers/auth1`)).toEqual([
      {
        functionArn: FUNCTION_ARN.replace('orders-handler', 'orders-archive'),
        grantPermission: true,
      },
    ]);
  });

  it('should keep the typed identity source when another one was added, and save it again', async () => {
    // Arrange
    const user = userEvent.setup();
    const added = [...tokenAuthorizer.identitySources, 'route.request.header.Added'];
    let stored = tokenAuthorizer;
    const fetchMock = mockWebSocketApi({
      [`${API_PATH}/authorizers`]: () => ({ body: { authorizers: [stored] } }),
      [`PUT ${API_PATH}/authorizers/auth1`]: refuseOnceAsChanged(
        () => {
          stored = { ...tokenAuthorizer, identitySources: added };
        },
        { body: { authorizer: tokenAuthorizer } },
      ),
    });
    renderApp(`${PAGE_PATH}/authorizers`);
    await user.click(await screen.findByRole('radio', { name: /token/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit authorizer' }));
    const source = dialog.getByRole('textbox', { name: 'Identity source name 1' });
    fireEvent.change(source, { target: { value: 'Mine' } });

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(await dialog.findByText(/Added.* now\. Saving again replaces them/)).toBeInTheDocument();
    expect(source).toHaveValue('Mine');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated authorizer token.')).toBeInTheDocument();
    const bodies = getRequestBodies(fetchMock, 'PUT', `${API_PATH}/authorizers/auth1`);
    expect(bodies).toEqual([
      expect.objectContaining({ loaded: { identitySources: tokenAuthorizer.identitySources } }),
      expect.objectContaining({ loaded: { identitySources: added } }),
    ]);
    expect(bodies[1]).toMatchObject({ identitySources: [expect.stringMatching(/\.Mine$/)] });
  });

  it('should refuse a taken name and an empty identity source name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi();
    renderApp(`${PAGE_PATH}/authorizers`);
    await user.click(await screen.findByRole('button', { name: 'Create authorizer' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Create authorizer' }));

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Name' }), 'token');
    await user.clear(dialog.getByRole('textbox', { name: 'Identity source name 1' }));
    await user.click(dialog.getByRole('button', { name: 'Create authorizer' }));

    // Assert
    expect(dialog.getByText('The API already has an authorizer token.')).toBeInTheDocument();
    expect(dialog.getByText('Enter a name.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API_PATH}/authorizers`)).toEqual([]);
  });
});

describe('WebSocket API routes page', () => {
  it('should list routes with their integrations', async () => {
    // Arrange
    mockWebSocketApi();

    // Act
    renderApp(`${PAGE_PATH}/routes`);

    // Assert
    const connectRow = (await screen.findByText('$connect')).closest('tr') as HTMLElement;
    expect(within(connectRow).getByText('orders-handler (Lambda)')).toBeInTheDocument();
    expect(within(connectRow).getByText('Not required')).toBeInTheDocument();
    const pingRow = screen.getByText('ping').closest('tr') as HTMLElement;
    expect(within(pingRow).getByText('Mock')).toBeInTheDocument();
    expect(within(pingRow).getByText('Sent to the client')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'chat' })).toBeInTheDocument();
  });

  it('should refuse a taken route key and create a route with an HTTP integration', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      [`POST ${API_PATH}/routes`]: { status: 201, body: { routes } },
    });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('button', { name: 'Create route' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByPlaceholderText('sendmessage'), 'ping');
    await user.click(within(dialog).getByRole('button', { name: 'Create route' }));
    expect(within(dialog).getByText('The API already has a ping route.')).toBeInTheDocument();

    // Act
    await user.clear(within(dialog).getByPlaceholderText('sendmessage'));
    await user.type(within(dialog).getByPlaceholderText('sendmessage'), 'notify');
    await user.click(within(dialog).getByRole('button', { name: /^Integration type/ }));
    await user.click(await within(dialog).findByRole('option', { name: /HTTP/ }));
    await user.type(
      within(dialog).getByPlaceholderText('https://example.com'),
      'https://example.com/hook',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Create route' }));

    // Assert
    expect(await screen.findByText('Successfully created route notify.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API_PATH}/routes`)).toEqual([
      {
        routeKey: 'notify',
        integration: { type: 'http', method: 'POST', url: 'https://example.com/hook' },
        twoWay: false,
      },
    ]);
  });

  it('should create a Lambda route without proxy, with templates', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      [`POST ${API_PATH}/routes`]: { status: 201, body: { routes } },
    });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('button', { name: 'Create route' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByPlaceholderText('sendmessage'), 'send');
    await user.type(dialog.getByRole('combobox', { name: /Lambda function/ }), FUNCTION_ARN);
    await user.click(dialog.getByRole('checkbox', { name: /Lambda proxy integration/ }));
    fireEvent.change(dialog.getByRole('textbox', { name: 'Request template' }), {
      target: { value: ' ' },
    });
    await user.click(dialog.getByRole('button', { name: 'Create route' }));
    expect(dialog.getByText('Enter the request template.')).toBeInTheDocument();

    // Act
    fireEvent.change(dialog.getByRole('textbox', { name: 'Request template' }), {
      target: { value: '{"text": "$input.path(\'$.text\')"}' },
    });
    fireEvent.change(dialog.getByRole('textbox', { name: /^Response template/ }), {
      target: { value: '{"reply": "$input.path(\'$.text\')"}' },
    });
    await user.click(dialog.getByRole('checkbox', { name: /Send the integration's response/ }));
    await user.click(dialog.getByRole('button', { name: 'Create route' }));

    // Assert
    expect(await screen.findByText('Successfully created route send.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API_PATH}/routes`)).toEqual([
      {
        routeKey: 'send',
        integration: {
          type: 'lambda',
          functionArn: FUNCTION_ARN,
          grantPermission: true,
          templates: {
            request: '{"text": "$input.path(\'$.text\')"}',
            response: '{"reply": "$input.path(\'$.text\')"}',
          },
        },
        twoWay: true,
      },
    ]);
  });

  it('should change a route to stop answering the client', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      [`PUT ${API_PATH}/routes/r2`]: { body: { routes } },
    });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('radio', { name: /ping/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit route ping' });

    // Act
    await user.click(
      within(dialog).getByRole('checkbox', { name: /Send the integration's response/ }),
    );
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Response' }), {
      target: { value: 'ok' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated route ping.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/routes/r2`)).toEqual([
      {
        integration: { type: 'mock', responseBody: 'ok' },
        twoWay: false,
        loaded: routes[1]?.integration,
      },
    ]);
  });

  it('should send nothing when a route is saved without a change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi();
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('radio', { name: /ping/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit route ping' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/routes/r2`)).toEqual([]);
  });

  it('should leave an integration that the dialog cannot show as it is', async () => {
    // Arrange
    const user = userEvent.setup();
    const otherRoute: WebSocketRoute = {
      ...(routes[1] as WebSocketRoute),
      integration: {
        id: 'i3',
        type: 'other',
        functionArn: null,
        method: 'POST',
        url: 'https://example.com/hook',
        responseBody: null,
        templates: null,
      },
    };
    const fetchMock = mockWebSocketApi({
      [`${API_PATH}/routes`]: { body: { routes: [otherRoute] } },
      [`PUT ${API_PATH}/routes/r2`]: { body: { routes: [otherRoute] } },
    });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('radio', { name: /ping/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit route ping' }));
    expect(dialog.getByRole('button', { name: /^Integration type/ })).toHaveTextContent(
      'Current integration',
    );

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Send the integration's response/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated route ping.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/routes/r2`)).toEqual([
      { twoWay: false },
    ]);
  });

  it('should change the proxy choice of a function with a stage variable', async () => {
    // Arrange
    const user = userEvent.setup();
    const functionArn = FUNCTION_ARN.replace('orders-handler', '${stageVariables.fn}');
    const [connectRoute] = routes as [WebSocketRoute];
    const route = {
      ...connectRoute,
      routeKey: 'ping',
      integration: connectRoute.integration && { ...connectRoute.integration, functionArn },
    };
    const fetchMock = mockWebSocketApi({
      [`${API_PATH}/routes`]: { body: { routes: [route] } },
      [`PUT ${API_PATH}/routes/r1`]: { body: { routes: [route] } },
    });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('radio', { name: /ping/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit route ping' }));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /proxy integration/i }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated route ping.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/routes/r1`)).toEqual([
      expect.objectContaining({ integration: expect.objectContaining({ functionArn }) }),
    ]);
  });

  it('should keep the typed response after a change made elsewhere, then save over it', async () => {
    // Arrange
    const user = userEvent.setup();
    const [connectRoute, pingRoute] = routes as [WebSocketRoute, WebSocketRoute];
    const changedIntegration = {
      ...(pingRoute.integration as NonNullable<WebSocketRoute['integration']>),
      type: 'http' as const,
      method: 'POST',
      url: 'https://example.com/elsewhere',
      responseBody: null,
    };
    let storedRoutes = routes;
    const fetchMock = mockWebSocketApi({
      [`${API_PATH}/routes`]: () => ({ body: { routes: storedRoutes } }),
      [`PUT ${API_PATH}/routes/r2`]: refuseOnceAsChanged(
        () => {
          storedRoutes = [connectRoute, { ...pingRoute, integration: changedIntegration }];
        },
        { body: { routes } },
      ),
    });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('radio', { name: /ping/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit route ping' }));
    fireEvent.change(dialog.getByRole('textbox', { name: 'Response' }), {
      target: { value: 'mine' },
    });

    // Act
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(await dialog.findByText(/https:\/\/example\.com\/elsewhere/)).toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: 'Response' })).toHaveValue('mine');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated route ping.')).toBeInTheDocument();
    const integration = { type: 'mock', responseBody: 'mine' };
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/routes/r2`)).toEqual([
      { integration, loaded: pingRoute.integration },
      { integration, loaded: changedIntegration },
    ]);
  });

  it('should show a refused save inside the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWebSocketApi({
      [`PUT ${API_PATH}/routes/r2`]: {
        status: 400,
        body: errorBody('BadRequestException', 'Invalid template'),
      },
    });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('radio', { name: /ping/ }));
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit route ping' }));

    // Act
    fireEvent.change(dialog.getByRole('textbox', { name: 'Response' }), {
      target: { value: 'mine' },
    });
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await expectErrorInDialog('Edit route ping', {
      header: 'Failed to update route ping',
      message: 'Invalid template',
    });
  });

  it('should delete the selected route', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({ [`DELETE ${API_PATH}/routes/r1`]: { status: 204 } });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('radio', { name: /\$connect/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(/\$connect was deleted\./)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_PATH}/routes/r1`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('should say so when the API does not exist', async () => {
    // Arrange
    mockWebSocketApi({
      [API_PATH]: {
        status: 404,
        body: errorBody('NotFoundException', 'Invalid API identifier specified'),
      },
    });

    // Act
    renderApp(`${PAGE_PATH}/routes`);

    // Assert
    expect(await screen.findByText('API not found')).toBeInTheDocument();
  });
});

describe('WebSocket API stages page', () => {
  it('should show where each stage writes access logs and turn them on', async () => {
    // Arrange
    const user = userEvent.setup();
    const accessLogPath = `${API_PATH}/stages/manual/access-log`;
    const fetchMock = mockWebSocketApi({
      [`PUT ${accessLogPath}`]: { body: { stages } },
      '/api/cloudwatch/log-groups': { body: { logGroups: [{ name: 'chat-access' }] } },
    });
    renderApp(`${PAGE_PATH}/stages`);
    expect(await screen.findByRole('link', { name: 'chat-access' })).toHaveAttribute(
      'href',
      '/cloudwatch/log-groups/chat-access',
    );
    expect(screen.getByRole('row', { name: /manual/ })).toHaveTextContent('Off');

    // Act
    await user.click(screen.getByRole('radio', { name: /manual/ }));
    await user.click(screen.getByRole('button', { name: 'Edit access logging' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit access logging' }));
    await user.click(dialog.getByRole('checkbox', { name: /Turn on/ }));
    await user.type(dialog.getByRole('combobox', { name: /Log destination/ }), 'chat-access');
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the access logging of stage manual.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', accessLogPath)).toEqual([
      {
        destinationArn: 'arn:aws:logs:us-east-1:000000000000:log-group:chat-access',
        format: WEBSOCKET_ACCESS_LOG_FORMATS.JSON,
        loaded: null,
      },
    ]);
  });

  it('should show WebSocket URLs and deploy only stages without auto-deploy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      [`POST ${API_PATH}/deployments`]: { status: 201, body: { stages } },
    });
    renderApp(`${PAGE_PATH}/stages`);
    expect(await screen.findByText('wss://127.0.0.1:9301/production')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /production/ }));
    expect(screen.getByRole('button', { name: 'Deploy' })).toHaveAttribute('aria-disabled', 'true');

    // Act
    await user.click(screen.getByRole('radio', { name: /manual/ }));
    await user.click(screen.getByRole('button', { name: 'Deploy' }));
    const dialog = await screen.findByRole('dialog', { name: 'Deploy to stage manual' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Deployment description' }), 'v1');
    await user.click(within(dialog).getByRole('button', { name: 'Deploy' }));

    // Assert
    expect(await screen.findByText('Successfully deployed to stage manual.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API_PATH}/deployments`)).toEqual([
      { stageName: 'manual', description: 'v1' },
    ]);
  });

  it('should refuse a taken stage name and create a stage', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      [`POST ${API_PATH}/stages`]: { status: 201, body: { stages } },
    });
    renderApp(`${PAGE_PATH}/stages`);
    await user.click(await screen.findByRole('button', { name: 'Create stage' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create stage' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Stage name' }), 'manual');
    await user.click(within(dialog).getByRole('button', { name: 'Create stage' }));
    expect(within(dialog).getByText('The API already has a stage manual.')).toBeInTheDocument();

    // Act
    await user.type(within(dialog).getByRole('textbox', { name: 'Stage name' }), '-2');
    await user.click(within(dialog).getByRole('checkbox', { name: /Auto-deploy/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Create stage' }));

    // Assert
    expect(await screen.findByText('Successfully created stage manual-2.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API_PATH}/stages`)).toEqual([
      { name: 'manual-2', description: '', autoDeploy: true },
    ]);
  });
});

describe('WebSocket API $connect authorization', () => {
  it('should attach a Lambda authorizer and require an API key on $connect only', async () => {
    // Arrange
    const user = userEvent.setup();
    const authorizationPath = `${API_PATH}/routes/r1/authorization`;
    const fetchMock = mockWebSocketApi({
      [`PUT ${authorizationPath}`]: { body: { routes } },
    });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('radio', { name: /ping/ }));
    expect(screen.getByRole('button', { name: 'Edit authorization' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    // Act
    await user.click(screen.getByRole('radio', { name: /\$connect/ }));
    await user.click(screen.getByRole('button', { name: 'Edit authorization' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit authorization' }));
    await user.click(dialog.getByRole('radio', { name: /Lambda authorizer/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(dialog.getByText('Choose an authorizer.')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: /^Authorizer/ }));
    await user.click(await dialog.findByRole('option', { name: /token/ }));
    await user.click(dialog.getByRole('checkbox', { name: /API key required/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the authorization of $connect.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', authorizationPath)).toEqual([
      {
        authorizationType: 'CUSTOM',
        authorizerId: 'auth1',
        apiKeyRequired: true,
        loaded: { authorizationType: 'NONE', authorizerId: null, apiKeyRequired: false },
      },
    ]);
  });

  it('should keep the chosen authorization after a change made elsewhere, then save over it', async () => {
    // Arrange
    const user = userEvent.setup();
    const [connectRoute, pingRoute] = routes as [WebSocketRoute, WebSocketRoute];
    const authorizationPath = `${API_PATH}/routes/r1/authorization`;
    let storedRoutes = routes;
    const fetchMock = mockWebSocketApi({
      [`${API_PATH}/routes`]: () => ({ body: { routes: storedRoutes } }),
      [`PUT ${authorizationPath}`]: refuseOnceAsChanged(
        () => {
          storedRoutes = [{ ...connectRoute, authorizationType: 'AWS_IAM' }, pingRoute];
        },
        { body: { routes } },
      ),
    });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('radio', { name: /\$connect/ }));
    await user.click(screen.getByRole('button', { name: 'Edit authorization' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit authorization' }));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /API key required/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(await dialog.findByText(/no API key is required/)).toBeInTheDocument();
    expect(dialog.getByRole('checkbox', { name: /API key required/ })).toBeChecked();
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the authorization of $connect.'),
    ).toBeInTheDocument();
    const edited = { authorizationType: 'NONE', authorizerId: null, apiKeyRequired: true };
    expect(getRequestBodies(fetchMock, 'PUT', authorizationPath)).toEqual([
      { ...edited, loaded: { ...edited, apiKeyRequired: false } },
      {
        ...edited,
        loaded: { authorizationType: 'AWS_IAM', authorizerId: null, apiKeyRequired: false },
      },
    ]);
  });
});

describe('WebSocket API models', () => {
  it('should list models with the routes that use them and create one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      [`POST ${API_PATH}/models`]: { status: 201, body: { model: pingModel } },
    });
    renderApp(`${PAGE_PATH}/models`);
    // Used by: the ping route
    expect(
      within(await screen.findByRole('row', { name: /Ping/ })).getByText('ping'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Create model' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Create model' }));
    await user.type(dialog.getByRole('textbox', { name: 'Name' }), 'Ping');
    await user.click(dialog.getByRole('button', { name: 'Create model' }));
    expect(dialog.getByText('A model named Ping already exists in this API.')).toBeInTheDocument();

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Name' }), 'Message');
    await user.click(dialog.getByRole('button', { name: 'Create model' }));

    // Assert
    expect(await screen.findByText('Successfully created model PingMessage.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API_PATH}/models`)).toEqual([
      {
        name: 'PingMessage',
        description: '',
        contentType: 'application/json',
        schema: expect.stringContaining('"type": "object"') as string,
      },
    ]);
  });

  it('should pick the model of a message by an expression, but not on $connect', async () => {
    // Arrange
    const user = userEvent.setup();
    const requestModelsPath = `${API_PATH}/routes/r2/request-models`;
    const fetchMock = mockWebSocketApi({ [`PUT ${requestModelsPath}`]: { body: { routes } } });
    renderApp(`${PAGE_PATH}/routes`);
    expect(await screen.findByRole('row', { name: /ping/ })).toHaveTextContent('Ping');
    await user.click(screen.getByRole('radio', { name: /\$connect/ }));
    expect(screen.getByRole('button', { name: 'Edit request models' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('radio', { name: /ping/ }));
    await user.click(screen.getByRole('button', { name: 'Edit request models' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit request models of ping' }),
    );
    await user.click(dialog.getByRole('button', { name: 'Add model' }));
    await user.type(dialog.getByRole('textbox', { name: 'Model key 2' }), 'image');
    await user.click(dialog.getByRole('button', { name: /Choose a model/ }));
    await user.click(await dialog.findByRole('option', { name: /Ping/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));
    expect(
      dialog.getByText('Without a model selection expression, use the key $default.'),
    ).toBeInTheDocument();

    // Act
    fireEvent.change(dialog.getByRole('textbox', { name: 'Model selection expression' }), {
      target: { value: '$request.body.kind' },
    });
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the request models of route ping.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', requestModelsPath)).toEqual([
      {
        modelSelectionExpression: '$request.body.kind',
        models: [
          { key: '$default', modelName: 'Ping' },
          { key: 'image', modelName: 'Ping' },
        ],
        loaded: { modelSelectionExpression: null, requestModels: { $default: 'Ping' } },
      },
    ]);
  });

  it('should stop checking the messages of a route when its models are removed', async () => {
    // Arrange
    const user = userEvent.setup();
    const requestModelsPath = `${API_PATH}/routes/r2/request-models`;
    const fetchMock = mockWebSocketApi({ [`PUT ${requestModelsPath}`]: { body: { routes } } });
    renderApp(`${PAGE_PATH}/routes`);
    await user.click(await screen.findByRole('radio', { name: /ping/ }));
    await user.click(screen.getByRole('button', { name: 'Edit request models' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edit request models of ping' }),
    );

    // Act
    await user.click(dialog.getByRole('button', { name: 'Remove model $default' }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the request models of route ping.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', requestModelsPath)).toEqual([
      {
        modelSelectionExpression: null,
        models: [],
        loaded: { modelSelectionExpression: null, requestModels: { $default: 'Ping' } },
      },
    ]);
  });
});

describe('WebSocket API metrics page', () => {
  const NOW = new Date('2026-12-19T09:00:00.000Z');
  const THREE_HOURS_MS = 3 * 3_600_000;

  function metricsUrl(stageName: string): string {
    const startTime = NOW.getTime() - THREE_HOURS_MS;
    return `${API_PATH}/stages/${stageName}/metrics?startTime=${startTime}&endTime=${NOW.getTime()}&period=60`;
  }

  beforeEach(() => {
    // Only Date is faked: the graphs ask for a window that ends now
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should graph the first stage and switch to another stage', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      [metricsUrl('manual')]: {
        body: {
          metrics: [
            {
              id: 'messageCount',
              label: 'MessageCount',
              points: [{ timestamp: '2026-12-19T08:30:00.000Z', value: 4 }],
            },
          ],
        },
      },
      [metricsUrl('production')]: { body: { metrics: [] } },
    });
    renderApp(`${PAGE_PATH}/metrics`);
    expect(await screen.findByRole('heading', { name: 'Stage metrics' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Message count (sum)' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Integration errors (sum)' })).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /^Stage/ }));
    await user.click(await screen.findByRole('option', { name: 'production' }));

    // Assert
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(metricsUrl('production')),
    );
  });

  it('should say that an API without stages has no metrics', async () => {
    // Arrange
    mockWebSocketApi({ [`${API_PATH}/stages`]: { body: { stages: [] } } });

    // Act
    renderApp(`${PAGE_PATH}/metrics`);

    // Assert
    expect(await screen.findByText('Create a stage to see its metrics.')).toBeInTheDocument();
  });
});

describe('WebSocket API settings page', () => {
  it('should show the endpoint and save a cleared description and the API key source', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWebSocketApi({
      [`PUT ${API_PATH}`]: { body: { api: { ...chatApi, description: null } } },
    });
    renderApp(`${PAGE_PATH}/settings`);
    expect(await screen.findByText('wss://127.0.0.1:9301')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit API details' });

    // Act
    await user.clear(within(dialog).getByRole('textbox', { name: 'Description' }));
    await user.click(within(dialog).getByRole('button', { name: /^API key selection expression/ }));
    await user.click(await within(dialog).findByRole('option', { name: /usageIdentifierKey/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated API chat.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', API_PATH)).toEqual([
      {
        description: '',
        apiKeySelectionExpression: '$context.authorizer.usageIdentifierKey',
      },
    ]);
  });

  it('should replace the tags of the API through the HTTP API tag routes', async () => {
    // Arrange
    const user = userEvent.setup();
    const tagsPath = `/api/apigateway/http-apis/${API_ID}/tags`;
    const fetchMock = mockWebSocketApi({
      [tagsPath]: { body: { tags: { env: 'dev', team: 'chat' } } },
      [`PUT ${tagsPath}`]: { status: 204 },
    });
    renderApp(`${PAGE_PATH}/settings`);
    expect(await screen.findByRole('heading', { name: /^Tags/ })).toHaveTextContent('(2)');

    // Act
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });
    await user.click(within(dialog).getAllByRole('button', { name: 'Remove' })[0]!);
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated the tags of chat.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', tagsPath)).toEqual([
      { tags: { team: 'chat' }, loaded: { env: 'dev', team: 'chat' } },
    ]);
  });
});
