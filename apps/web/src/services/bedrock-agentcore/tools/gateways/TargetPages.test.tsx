import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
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
const PROVIDER_ARN =
  'arn:aws:bedrock-agentcore:us-east-1:000000000000:token-vault/default/apikeycredentialprovider/lc';

function mockAddTargetApi() {
  return mockApi({
    [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
    [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
    [`POST ${API.targets(GATEWAY_ID)}`]: { status: 201, body: { target: lambdaTarget() } },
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

    it('should add an OpenAPI target with an API key provider', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAddTargetApi();
      renderApp(PAGE);
      await user.type(await screen.findByPlaceholderText('Enter target name'), 'lc-openapi');
      await user.click(screen.getByRole('radio', { name: /OpenAPI schema/ }));
      fireEvent.change(screen.getByRole('textbox', { name: 'OpenAPI schema' }), {
        target: { value: '{"openapi":"3.0.0"}' },
      });
      await user.click(screen.getByRole('radio', { name: 'API key' }));
      await user.type(screen.getByLabelText('API key credential provider ARN'), PROVIDER_ARN);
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
            providerArn: PROVIDER_ARN,
            location: 'HEADER',
            parameterName: 'x-api-key',
          },
        },
      ]);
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
