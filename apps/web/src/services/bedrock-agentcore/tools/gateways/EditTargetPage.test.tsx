import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API as IDENTITY_MEMORY_API,
  createOAuthClientSummary,
} from '../../identity-memory/identity-memory-test-data';
import {
  API,
  GATEWAY_ID,
  gateway,
  LAMBDA_ARN,
  LAMBDA_TARGET_ID,
  lambdaTarget,
  TOOL_SCHEMA,
} from '../tools-test-data';
import type { OutboundAuth, Target } from '../tools-types';

const DETAILS_PAGE = `/bedrock-agentcore/gateways/${GATEWAY_ID}/targets/${LAMBDA_TARGET_ID}`;
const TARGET = API.target(GATEWAY_ID, LAMBDA_TARGET_ID);
const PROVIDER_ARN =
  'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default/oauth2credentialprovider/lc';
const NO_CONFIGURATION = {
  lambdaArn: null,
  toolSchema: null,
  openApiSchema: null,
  endpoint: null,
};

function auth(overrides: Partial<OutboundAuth> = {}): OutboundAuth {
  return {
    type: 'OAUTH',
    iamService: null,
    providerArn: PROVIDER_ARN,
    scopes: ['read'],
    grantType: 'CLIENT_CREDENTIALS',
    location: null,
    parameterName: null,
    prefix: null,
    ...overrides,
  };
}

function openApiTarget(overrides: Partial<Target> = {}): Target {
  return lambdaTarget({
    name: 'orders',
    targetType: 'OPEN_API_SCHEMA',
    configuration: {
      ...NO_CONFIGURATION,
      type: 'OPEN_API_SCHEMA',
      openApiSchema: '{"openapi":"3.0.0"}',
    },
    outboundAuth: [auth()],
    ...overrides,
  });
}

function mockTarget(target: Target) {
  return mockApi({
    [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
    [TARGET]: { body: { target } },
    [`PATCH ${TARGET}`]: { body: { target } },
  });
}

/** The target is changed elsewhere while its form is open. */
function mockChangedTarget(opened: Target, changed: Target) {
  return mockApi({
    [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
    ...changedElsewhere({
      read: TARGET,
      save: `PATCH ${TARGET}`,
      before: { target: opened },
      after: { target: changed },
      saved: { status: 200, body: { target: changed } },
    }),
  });
}

async function openForm(): Promise<HTMLElement> {
  renderApp(`${DETAILS_PAGE}/edit`);
  return screen.findByRole('textbox', { name: 'Target name' });
}

const save = () => screen.getByRole('button', { name: 'Save changes' });

/** What a save tells about the target that the form was opened with. */
function loadedFrom({ configuration, outboundAuth }: Target) {
  return { configuration, outboundAuth };
}

describe('EditTargetPage', () => {
  it('should send only the new description', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTarget(lambdaTarget());
    await openForm();

    // Act
    await user.type(screen.getByRole('textbox', { name: /Description/ }), 'Weather');
    await user.click(save());

    // Assert
    expect(await screen.findByText('Target lc-agentcore-tools-lambda updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET)).toEqual([{ description: 'Weather' }]);
  });

  it('should send nothing when only the layout of the tool schema differs', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTarget(lambdaTarget());
    await openForm();

    // Act
    fireEvent.change(screen.getByLabelText('Tool schema'), {
      target: { value: JSON.stringify(TOOL_SCHEMA) },
    });
    await user.click(save());

    // Assert
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull());
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET)).toEqual([]);
  });

  it('should send a new tool schema with the one that the page was opened with', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTarget(lambdaTarget());
    const toolSchema = [{ ...TOOL_SCHEMA[0], name: 'get_forecast' }];
    await openForm();

    // Act
    fireEvent.change(screen.getByLabelText('Tool schema'), {
      target: { value: JSON.stringify(toolSchema) },
    });
    await user.click(save());

    // Assert
    await screen.findByText('Target lc-agentcore-tools-lambda updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET)).toEqual([
      { configuration: { type: 'LAMBDA', toolSchema }, loaded: loadedFrom(lambdaTarget()) },
    ]);
  });

  it('should keep a schema in S3 and an outbound auth that it has no fields for', async () => {
    // Arrange
    const user = userEvent.setup();
    const target = lambdaTarget({
      configuration: { ...NO_CONFIGURATION, type: 'LAMBDA', lambdaArn: LAMBDA_ARN },
      outboundAuth: [auth({ type: 'TOKEN_EXCHANGE' })],
    });
    const fetchMock = mockTarget(target);
    const name = await openForm();

    // Act
    await user.clear(name);
    await user.type(name, 'weather');
    await user.click(save());

    // Assert
    await screen.findByText(/^Target .* updated\.$/);
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET)).toEqual([{ name: 'weather' }]);
  });

  it('should say which settings of a target it cannot change', async () => {
    mockTarget(
      lambdaTarget({
        targetType: null,
        configuration: { ...NO_CONFIGURATION, type: 'OTHER' },
        outboundAuth: [auth({ type: 'GATEWAY_IAM_ROLE', iamService: 'execute-api' })],
      }),
    );
    await openForm();
    expect(
      screen.getByText('Playground has no form for this configuration. It stays as it is.'),
    ).toBeVisible();
    expect(
      screen.getByText('IAM role. Playground has no form for it. It stays as it is.'),
    ).toBeVisible();
  });

  it('should change an OpenAPI schema in YAML that was stored elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const target = openApiTarget({
      configuration: {
        ...NO_CONFIGURATION,
        type: 'OPEN_API_SCHEMA',
        openApiSchema: 'openapi: 3.0.0',
      },
    });
    const fetchMock = mockTarget(target);
    await openForm();

    // Act
    fireEvent.change(screen.getByLabelText('OpenAPI schema'), {
      target: { value: 'openapi: 3.1.0' },
    });
    await user.click(save());

    // Assert
    await screen.findByText('Target orders updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET)).toEqual([
      {
        configuration: { type: 'OPEN_API_SCHEMA', schema: 'openapi: 3.1.0' },
        loaded: loadedFrom(target),
      },
    ]);
  });

  it('should name a stored OAuth client that is gone and still save another change', async () => {
    // Arrange
    const user = userEvent.setup();
    const target = openApiTarget();
    const fetchMock = mockApi({
      [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
      [IDENTITY_MEMORY_API.oauthClients]: {
        body: { credentialProviders: [createOAuthClientSummary()] },
      },
      [TARGET]: { body: { target } },
      [`PATCH ${TARGET}`]: { body: { target } },
    });
    await openForm();
    expect(
      await screen.findByText(`The list of OAuth clients doesn't have ${PROVIDER_ARN}.`),
    ).toBeVisible();

    // Act
    await user.type(screen.getByRole('textbox', { name: /Description/ }), 'Orders');
    await user.click(save());

    // Assert
    await screen.findByText('Target orders updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET)).toEqual([{ description: 'Orders' }]);
  });

  it('should keep what was typed when the outbound auth was changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const changed = openApiTarget({
      description: 'Changed elsewhere',
      outboundAuth: [auth({ scopes: ['admin'] })],
    });
    const fetchMock = mockChangedTarget(openApiTarget(), changed);
    await openForm();
    const scopes = screen.getByRole('textbox', { name: 'Scopes' });

    // Act
    await user.clear(scopes);
    await user.type(scopes, 'read, write');
    await user.click(save());
    expect(await screen.findByText('Scopes: admin')).toBeVisible();

    // Assert
    expect(screen.getByRole('textbox', { name: 'Scopes' })).toHaveValue('read, write');
    expect(screen.getByRole('textbox', { name: /Description/ })).toHaveValue('Changed elsewhere');
    await user.click(save());
    await screen.findByText('Target orders updated.');
    const outboundAuth = { type: 'OAUTH', providerArn: PROVIDER_ARN, scopes: ['read', 'write'] };
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET)).toEqual([
      { outboundAuth, loaded: loadedFrom(openApiTarget()) },
      { outboundAuth, loaded: loadedFrom(changed) },
    ]);
  });

  it('should save the endpoint that it shows with the new credentials, not one from elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const endpointTarget = (endpoint: string) =>
      openApiTarget({
        targetType: 'MCP_SERVER',
        configuration: { ...NO_CONFIGURATION, type: 'MCP_SERVER', endpoint },
      });
    const opened = endpointTarget('https://seen.example.com/mcp');
    const changed = endpointTarget('https://other.example.com/mcp');
    const fetchMock = mockChangedTarget(opened, changed);
    await openForm();

    // Act
    await user.click(screen.getByRole('button', { name: /^OAuth credential provider/ }));
    await user.click(await screen.findByRole('option', { name: 'Enter ARN' }));
    await user.type(screen.getByRole('textbox', { name: 'OAuth credential provider ARN' }), '-2');
    await user.click(save());
    await screen.findByText('MCP endpoint: https://other.example.com/mcp');
    expect(screen.getByRole('textbox', { name: 'MCP endpoint' })).toHaveValue(
      'https://seen.example.com/mcp',
    );
    await user.click(save());

    // Assert
    await screen.findByText('Target orders updated.');
    const outboundAuth = { type: 'OAUTH', providerArn: `${PROVIDER_ARN}-2`, scopes: ['read'] };
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET)).toEqual([
      { outboundAuth, loaded: loadedFrom(opened) },
      {
        configuration: { type: 'MCP_SERVER', endpoint: 'https://seen.example.com/mcp' },
        outboundAuth,
        loaded: loadedFrom(changed),
      },
    ]);
  });

  it('should save the typed scopes over credentials that it has no fields for', async () => {
    // Arrange
    const user = userEvent.setup();
    const changed = openApiTarget({ outboundAuth: [auth({ type: 'TOKEN_EXCHANGE' })] });
    const fetchMock = mockChangedTarget(openApiTarget(), changed);
    await openForm();

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Scopes' }), ', write');
    await user.click(save());
    expect(await screen.findByText('Outbound Auth: Token exchange')).toBeVisible();
    await user.click(save());

    // Assert
    await screen.findByText('Target orders updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET).at(-1)).toEqual({
      outboundAuth: { type: 'OAUTH', providerArn: PROVIDER_ARN, scopes: ['read', 'write'] },
      loaded: loadedFrom(changed),
    });
  });

  it('should save the typed schema over one that was moved to S3', async () => {
    // Arrange
    const user = userEvent.setup();
    const changed = openApiTarget({
      configuration: { ...NO_CONFIGURATION, type: 'OPEN_API_SCHEMA' },
    });
    const fetchMock = mockChangedTarget(openApiTarget(), changed);
    await openForm();

    // Act
    fireEvent.change(screen.getByLabelText('OpenAPI schema'), {
      target: { value: '{"openapi":"3.1.0"}' },
    });
    await user.click(save());
    expect(await screen.findByText('OpenAPI schema: An object in Amazon S3')).toBeVisible();
    expect(screen.getByLabelText('OpenAPI schema')).toHaveValue('{"openapi":"3.1.0"}');
    await user.click(save());

    // Assert
    await screen.findByText('Target orders updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET).at(-1)).toEqual({
      configuration: { type: 'OPEN_API_SCHEMA', schema: '{"openapi":"3.1.0"}' },
      loaded: loadedFrom(changed),
    });
  });

  it('should show the schema that replaced one in S3 elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const inS3 = openApiTarget({
      configuration: { ...NO_CONFIGURATION, type: 'OPEN_API_SCHEMA' },
    });
    const fetchMock = mockChangedTarget(inS3, openApiTarget());
    await openForm();

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Scopes' }), ', write');
    await user.click(save());
    await screen.findByText(/changed since you opened this page/);
    expect(screen.getByLabelText('OpenAPI schema')).toHaveValue('{\n  "openapi": "3.0.0"\n}');
    await user.click(save());

    // Assert
    await screen.findByText('Target orders updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET).at(-1)).toEqual({
      outboundAuth: { type: 'OAUTH', providerArn: PROVIDER_ARN, scopes: ['read', 'write'] },
      loaded: loadedFrom(openApiTarget()),
    });
  });

  it('should save the whole target of the user when it was given another type elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const changed = openApiTarget({
      configuration: {
        ...NO_CONFIGURATION,
        type: 'MCP_SERVER',
        endpoint: 'https://mcp.example.com',
      },
      outboundAuth: [],
    });
    const fetchMock = mockChangedTarget(openApiTarget(), changed);
    await openForm();

    // Act
    fireEvent.change(screen.getByLabelText('OpenAPI schema'), {
      target: { value: '{"openapi":"3.1.0"}' },
    });
    await user.click(save());
    expect(await screen.findByText('Target type: MCP server')).toBeVisible();
    expect(screen.getByText('MCP endpoint: https://mcp.example.com')).toBeVisible();
    expect(screen.getByText('Outbound Auth: No authorization')).toBeVisible();
    await user.click(save());

    // Assert
    await screen.findByText('Target orders updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', TARGET).at(-1)).toEqual({
      configuration: { type: 'OPEN_API_SCHEMA', schema: '{"openapi":"3.1.0"}' },
      outboundAuth: { type: 'OAUTH', providerArn: PROVIDER_ARN, scopes: ['read'] },
      loaded: loadedFrom(changed),
    });
  });

  it('should say in plain words that the target was deleted meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
      [TARGET]: { body: { target: lambdaTarget() } },
      [`PATCH ${TARGET}`]: {
        status: 404,
        body: { error: { code: 'ResourceNotFoundException', message: 'No such target' } },
      },
    });
    await openForm();

    // Act
    await user.type(screen.getByRole('textbox', { name: /Description/ }), 'Weather');
    await user.click(save());

    // Assert
    expect(await screen.findByText(/It was deleted since you opened this page/)).toBeVisible();
  });
});
