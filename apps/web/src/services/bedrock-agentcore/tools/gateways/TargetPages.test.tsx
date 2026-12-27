import { fireEvent, screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { createApiKey, IDENTITY_API, KEY_NAME } from '../../identity/identity-test-data';
import {
  API as IDENTITY_MEMORY_API,
  CLIENT_NAME,
  createOAuthClientSummary,
} from '../../identity-memory/identity-memory-test-data';
import {
  API,
  GATEWAY_ID,
  gateway,
  LAMBDA_ARN,
  LAMBDA_TARGET_ID,
  lambdaTarget,
  MCP_TARGET_ID,
  TOOL_SCHEMA,
} from '../tools-test-data';

const PAGE = `/bedrock-agentcore/gateways/${GATEWAY_ID}/targets/create`;
const OTHER_KEY_ARN =
  'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default/apikeycredentialprovider/lc';

function mockAddTargetApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [IDENTITY_API.apiKeys]: { body: { credentialProviders: [createApiKey()] } },
    [IDENTITY_MEMORY_API.oauthClients]: {
      body: { credentialProviders: [createOAuthClientSummary()] },
    },
    [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
    [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
    [`POST ${API.targets(GATEWAY_ID)}`]: { status: 201, body: { target: lambdaTarget() } },
    ...overrides,
  });
}

/** Fills the form of an OpenAPI target up to its outbound auth. */
async function openOpenApiForm(user: UserEvent): Promise<void> {
  renderApp(PAGE);
  await user.type(await screen.findByPlaceholderText('Enter target name'), 'lc-openapi');
  await user.click(screen.getByRole('radio', { name: /OpenAPI schema/ }));
  fireEvent.change(screen.getByRole('textbox', { name: 'OpenAPI schema' }), {
    target: { value: '{"openapi":"3.0.0"}' },
  });
}

describe('Target pages', () => {
  describe('AddTargetPage', () => {
    it('should add a Lambda target with the tool schema from the editor', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAddTargetApi();
      renderApp(PAGE);
      await user.type(
        await screen.findByPlaceholderText('Enter target name'),
        'lc-agentcore-tools-lambda',
      );
      await user.type(
        screen.getByPlaceholderText('arn:aws:lambda:us-east-1:<account>:function:<name>'),
        LAMBDA_ARN,
      );
      fireEvent.change(screen.getByLabelText('Tool schema'), {
        target: { value: JSON.stringify(TOOL_SCHEMA) },
      });

      // Act
      await user.click(screen.getByRole('button', { name: 'Add target' }));

      // Assert
      expect(await screen.findByText('Target lc-agentcore-tools-lambda added.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.targets(GATEWAY_ID))).toEqual([
        {
          name: 'lc-agentcore-tools-lambda',
          configuration: { type: 'LAMBDA', lambdaArn: LAMBDA_ARN, toolSchema: TOOL_SCHEMA },
          outboundAuth: { type: 'GATEWAY_IAM_ROLE' },
        },
      ]);
    });

    it('should refuse a tool schema without tool definitions', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAddTargetApi();
      renderApp(PAGE);
      await user.type(await screen.findByPlaceholderText('Enter target name'), 'lc-tools');
      fireEvent.change(screen.getByLabelText('Tool schema'), { target: { value: '[]' } });

      // Act
      await user.click(screen.getByRole('button', { name: 'Add target' }));

      // Assert
      expect(
        screen.getByText('Enter a JSON array with at least one tool definition.'),
      ).toBeVisible();
      expect(screen.getByText('Enter a Lambda function ARN.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.targets(GATEWAY_ID))).toHaveLength(0);
    });

    it('should add an OpenAPI target with an API key from the list', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAddTargetApi();
      await openOpenApiForm(user);
      await user.click(screen.getByRole('radio', { name: 'API key' }));
      await user.click(screen.getByRole('button', { name: /^API key credential provider/ }));
      await user.click(await screen.findByRole('option', { name: new RegExp(KEY_NAME) }));
      await user.type(screen.getByPlaceholderText('x-api-key'), 'x-api-key');

      // Act
      await user.click(screen.getByRole('button', { name: 'Add target' }));

      // Assert
      expect(await screen.findByText(/added\./)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.targets(GATEWAY_ID))).toEqual([
        {
          name: 'lc-openapi',
          configuration: { type: 'OPEN_API_SCHEMA', schema: '{"openapi":"3.0.0"}' },
          outboundAuth: {
            type: 'API_KEY',
            providerArn: createApiKey().arn,
            location: 'HEADER',
            parameterName: 'x-api-key',
          },
        },
      ]);
    });

    it('should take the ARN of an API key when the list could not be loaded', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAddTargetApi({
        [IDENTITY_API.apiKeys]: {
          status: 500,
          body: { error: { code: 'INTERNAL', message: 'No answer.' } },
        },
      });
      await openOpenApiForm(user);
      await user.click(screen.getByRole('radio', { name: 'API key' }));
      await user.click(screen.getByRole('button', { name: /^API key credential provider/ }));
      expect(await screen.findByText('The API keys could not be loaded.')).toBeVisible();

      // Act
      await user.click(screen.getByRole('option', { name: 'Enter ARN' }));
      await user.type(
        screen.getByRole('textbox', { name: 'API key credential provider ARN' }),
        OTHER_KEY_ARN,
      );
      await user.click(screen.getByRole('button', { name: 'Add target' }));

      // Assert
      expect(await screen.findByText(/added\./)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.targets(GATEWAY_ID))).toEqual([
        expect.objectContaining({
          outboundAuth: { type: 'API_KEY', providerArn: OTHER_KEY_ARN, location: 'HEADER' },
        }),
      ]);
    });

    it('should not take the chosen OAuth client as an API key', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAddTargetApi();
      await openOpenApiForm(user);
      await user.click(screen.getByRole('button', { name: /^OAuth credential provider/ }));
      await user.click(await screen.findByRole('option', { name: new RegExp(CLIENT_NAME) }));

      // Act
      await user.click(screen.getByRole('radio', { name: 'API key' }));
      await user.click(screen.getByRole('button', { name: 'Add target' }));

      // Assert
      expect(screen.getByText('Choose a credential provider or enter its ARN.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.targets(GATEWAY_ID))).toHaveLength(0);
      await user.click(screen.getByRole('radio', { name: 'OAuth client' }));
      expect(screen.getByRole('button', { name: /^OAuth credential provider/ })).toHaveTextContent(
        CLIENT_NAME,
      );
    });

    it('should add an MCP server target without authorization', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAddTargetApi();
      renderApp(PAGE);
      await user.type(await screen.findByPlaceholderText('Enter target name'), 'lc-mcp');
      await user.click(screen.getByRole('radio', { name: /MCP server/ }));
      await user.type(
        screen.getByPlaceholderText('https://<server>/mcp'),
        'https://mcp.example.com/mcp',
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Add target' }));

      // Assert
      expect(await screen.findByText(/added\./)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.targets(GATEWAY_ID))).toEqual([
        {
          name: 'lc-mcp',
          configuration: { type: 'MCP_SERVER', endpoint: 'https://mcp.example.com/mcp' },
          outboundAuth: { type: 'NONE' },
        },
      ]);
    });
  });

  describe('TargetDetailsPage', () => {
    it('should show a Lambda target with its tool schema and no Synchronize', async () => {
      // Arrange
      mockApi({
        [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
        [API.target(GATEWAY_ID, LAMBDA_TARGET_ID)]: { body: { target: lambdaTarget() } },
      });

      // Act
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}/targets/${LAMBDA_TARGET_ID}`);

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'lc-agentcore-tools-lambda' }),
      ).toBeVisible();
      expect(screen.getByText(LAMBDA_ARN)).toBeVisible();
      expect(screen.getByText('IAM role')).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Synchronize' })).toBeNull();
    });

    it('should show why an MCP server target failed', async () => {
      // Arrange
      mockApi({
        [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
        [API.target(GATEWAY_ID, MCP_TARGET_ID)]: {
          body: {
            target: lambdaTarget({
              id: MCP_TARGET_ID,
              name: 'lc-agentcore-tools-mcp',
              status: 'FAILED',
              targetType: 'MCP_SERVER',
              statusReasons: ['The MCP server did not respond to the tool discovery request.'],
              configuration: {
                type: 'MCP_SERVER',
                lambdaArn: null,
                toolSchema: null,
                openApiSchema: null,
                endpoint: 'https://mcp.example.com/mcp',
              },
            }),
          },
        },
      });

      // Act
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}/targets/${MCP_TARGET_ID}`);

      // Assert
      expect(
        await screen.findByText('The MCP server did not respond to the tool discovery request.'),
      ).toBeVisible();
      expect(screen.getByText('https://mcp.example.com/mcp')).toBeVisible();
      // The role is what the service stores for an MCP server without authorization
      expect(screen.getByText('No authorization')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Synchronize' })).toBeEnabled();
    });
  });
});
