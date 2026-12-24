import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  GATEWAY_ID,
  gateway,
  MCP_TARGET_ID,
  ROLE_ARN,
  SERVICE_ROLES,
  targetSummary,
} from '../tools-test-data';

const DISCOVERY_URL = 'https://issuer.example.com/.well-known/openid-configuration';
const NEW_ROLE_ARN = 'arn:aws:iam::000000000000:role/AmazonBedrockAgentCoreGatewayRole_ab12';
const MCP_TARGET = targetSummary({
  id: MCP_TARGET_ID,
  name: 'lc-agentcore-tools-mcp',
  status: 'FAILED',
  targetType: 'MCP_SERVER',
});

describe('Gateway pages', () => {
  describe('GatewaysPage', () => {
    it('should show the console empty state with Edit and Delete disabled', async () => {
      // Arrange
      mockApi({ [API.gateways]: { body: { gateways: [] } } });

      // Act
      renderApp('/bedrock-agentcore/gateways');

      // Assert
      expect(await screen.findByText('No gateways found')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(screen.getByRole('tab', { name: 'Gateways' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });

    it('should ask for the targets to be deleted before the gateway', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API.gateways]: { body: { gateways: [gateway()] } },
        [API.targets(GATEWAY_ID)]: { body: { targets: [targetSummary()] } },
      });
      renderApp('/bedrock-agentcore/gateways');
      await user.click(await screen.findByRole('radio', { name: 'Select lc-agentcore-tools-gw' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));

      // Assert
      const dialog = await screen.findByRole('dialog', { name: 'Delete lc-agentcore-tools-gw?' });
      expect(
        await within(dialog).findByText(/Delete the targets of this gateway first/),
      ).toBeVisible();
      expect(within(dialog).queryByRole('textbox')).toBeNull();
      expect(getRequestBodies(fetchMock, 'DELETE', API.gateway(GATEWAY_ID))).toHaveLength(0);
    });

    it('should delete a gateway without targets', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [API.gateways]: () => ({ body: { gateways: isDeleted ? [] : [gateway()] } }),
        [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
        [`DELETE ${API.gateway(GATEWAY_ID)}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp('/bedrock-agentcore/gateways');
      await user.click(await screen.findByRole('radio', { name: 'Select lc-agentcore-tools-gw' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete lc-agentcore-tools-gw?' });

      // Act
      await user.type(await within(dialog).findByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Gateway lc-agentcore-tools-gw deleted.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', API.gateway(GATEWAY_ID))).toHaveLength(1);
    });

    it('should turn the actions on when the gateway selected while it changed is ready', async () => {
      // Arrange
      const user = userEvent.setup();
      let status = 'UPDATING';
      mockApi({ [API.gateways]: () => ({ body: { gateways: [gateway({ status })] } }) });
      renderApp('/bedrock-agentcore/gateways');
      await user.click(await screen.findByRole('radio', { name: 'Select lc-agentcore-tools-gw' }));
      expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();

      // Act
      status = 'READY';

      // Assert
      expect(await screen.findByText('Ready')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled();
    });
  });

  describe('CreateGatewayPage', () => {
    it('should check the JWT settings before sending anything', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({});
      renderApp('/bedrock-agentcore/gateways/create');
      await user.type(await screen.findByPlaceholderText('Enter gateway name'), 'lc-tools');
      await user.click(screen.getByRole('radio', { name: /Use JSON Web Tokens \(JWT\)/ }));
      await user.type(
        screen.getByPlaceholderText('https://<issuer>/.well-known/openid-configuration'),
        'https://issuer.example.com',
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Create gateway' }));

      // Assert
      expect(
        screen.getByText('Enter a URL that ends in /.well-known/openid-configuration.'),
      ).toBeVisible();
      expect(screen.getByText('Enter allowed audiences, allowed clients or both.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
      expect(getRequestBodies(fetchMock, 'POST', API.gateways)).toHaveLength(0);
    });

    it('should create the service role, then a JWT gateway, and open it', async () => {
      // Arrange
      const user = userEvent.setup();
      const created = gateway({
        authorizerType: 'CUSTOM_JWT',
        roleArn: NEW_ROLE_ARN,
        jwt: { discoveryUrl: DISCOVERY_URL, allowedAudiences: [], allowedClients: ['a', 'b'] },
      });
      const fetchMock = mockApi({
        [`POST ${API.serviceRoles}`]: {
          status: 201,
          body: {
            role: { name: 'role', arn: NEW_ROLE_ARN, servicePrincipals: [], createdAt: null },
          },
        },
        [`POST ${API.gateways}`]: { status: 201, body: { gateway: created } },
        [API.gateway(GATEWAY_ID)]: { body: { gateway: created } },
        [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
      });
      renderApp('/bedrock-agentcore/gateways/create');
      await user.type(
        await screen.findByPlaceholderText('Enter gateway name'),
        'lc-agentcore-tools-gw',
      );
      await user.click(screen.getByRole('radio', { name: /Use JSON Web Tokens \(JWT\)/ }));
      await user.type(
        screen.getByPlaceholderText('https://<issuer>/.well-known/openid-configuration'),
        DISCOVERY_URL,
      );
      await user.type(screen.getByPlaceholderText('Enter client IDs'), 'a, b');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create gateway' }));

      // Assert
      expect(await screen.findByText('Gateway lc-agentcore-tools-gw created.')).toBeVisible();
      const [roleBody] = getRequestBodies(fetchMock, 'POST', API.serviceRoles) as {
        roleName: string;
      }[];
      expect(roleBody?.roleName).toMatch(/^AmazonBedrockAgentCoreGatewayRole_/);
      expect(getRequestBodies(fetchMock, 'POST', API.gateways)).toEqual([
        {
          name: 'lc-agentcore-tools-gw',
          roleArn: NEW_ROLE_ARN,
          authorizer: {
            type: 'CUSTOM_JWT',
            discoveryUrl: DISCOVERY_URL,
            allowedAudiences: [],
            allowedClients: ['a', 'b'],
          },
        },
      ]);
      expect(await screen.findByText('JSON Web Tokens (JWT)')).toBeVisible();
    });

    it('should reuse the new service role when a create is retried after a failure', async () => {
      // Arrange
      const user = userEvent.setup();
      const created = gateway({ roleArn: NEW_ROLE_ARN });
      let gatewayCreates = 0;
      const fetchMock = mockApi({
        [`POST ${API.serviceRoles}`]: {
          status: 201,
          body: {
            role: { name: 'role', arn: NEW_ROLE_ARN, servicePrincipals: [], createdAt: null },
          },
        },
        [API.serviceRoles]: {
          body: {
            roles: [{ name: 'role', arn: NEW_ROLE_ARN, servicePrincipals: [], createdAt: null }],
          },
        },
        [`POST ${API.gateways}`]: () => {
          gatewayCreates += 1;
          return gatewayCreates === 1
            ? {
                status: 409,
                body: { error: { code: 'ConflictException', message: 'Gateway already exists' } },
              }
            : { status: 201, body: { gateway: created } };
        },
        [API.gateway(GATEWAY_ID)]: { body: { gateway: created } },
        [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
      });
      renderApp('/bedrock-agentcore/gateways/create');
      await user.type(
        await screen.findByPlaceholderText('Enter gateway name'),
        'lc-agentcore-tools-gw',
      );
      await user.click(screen.getByRole('button', { name: 'Create gateway' }));
      expect(await screen.findByText('Gateway already exists')).toBeVisible();

      // Act
      await user.click(screen.getByRole('button', { name: 'Create gateway' }));

      // Assert
      expect(await screen.findByText('Gateway lc-agentcore-tools-gw created.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(1);
      expect(getRequestBodies(fetchMock, 'POST', API.gateways)).toHaveLength(2);
    });
  });

  describe('EditGatewayPage', () => {
    it('should keep the name and send the full set again', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
        [`PUT ${API.gateway(GATEWAY_ID)}`]: {
          body: { gateway: gateway({ description: 'Updated' }) },
        },
        [API.serviceRoles]: { body: SERVICE_ROLES },
        [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
      });
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}/edit`);
      const name = await screen.findByPlaceholderText('Enter gateway name');
      const description = screen.getByPlaceholderText('Enter description');
      await user.clear(description);
      await user.type(description, 'Updated');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(name).toBeDisabled();
      expect(await screen.findByText('Gateway lc-agentcore-tools-gw updated.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PUT', API.gateway(GATEWAY_ID))).toEqual([
        { description: 'Updated', roleArn: ROLE_ARN, authorizer: { type: 'AWS_IAM' } },
      ]);
    });
  });

  describe('GatewayDetailsPage', () => {
    it('should synchronize an MCP server target and not a Lambda one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
        [API.targets(GATEWAY_ID)]: { body: { targets: [targetSummary(), MCP_TARGET] } },
        [`POST ${API.synchronize(GATEWAY_ID)}`]: { body: { target: { ...MCP_TARGET } } },
      });
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}`);
      await user.click(
        await screen.findByRole('radio', { name: 'Select lc-agentcore-tools-lambda' }),
      );
      const synchronize = screen.getByRole('button', { name: 'Synchronize' });
      const lambdaDisabled = synchronize.hasAttribute('disabled');
      await user.click(screen.getByRole('radio', { name: 'Select lc-agentcore-tools-mcp' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Synchronize' }));

      // Assert
      expect(lambdaDisabled).toBe(true);
      expect(await screen.findByText('Synchronizing target lc-agentcore-tools-mcp.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.synchronize(GATEWAY_ID))).toEqual([
        { targetId: MCP_TARGET_ID },
      ]);
      expect(screen.getByText('IAM permissions')).toBeVisible();
      expect(screen.getByText('Lambda ARN')).toBeVisible();
    });

    it('should delete the selected target after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const targetPath = API.target(GATEWAY_ID, MCP_TARGET_ID);
      let isDeleted = false;
      const fetchMock = mockApi({
        [API.gateway(GATEWAY_ID)]: lateRoute({ body: { gateway: gateway() } }),
        [API.targets(GATEWAY_ID)]: () => ({
          body: { targets: [targetSummary(), ...(isDeleted ? [] : [MCP_TARGET])] },
        }),
        [`DELETE ${targetPath}`]: () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}`);
      await user.click(await screen.findByRole('radio', { name: `Select ${MCP_TARGET.name}` }));
      await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1) as HTMLElement);
      const dialog = await screen.findByRole('dialog', { name: `Delete ${MCP_TARGET.name}?` });

      // Act
      await user.type(within(dialog).getByRole('textbox'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText(`Target ${MCP_TARGET.name} deleted.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', targetPath)).toHaveLength(1);
    });

    it('should turn Delete on when the target selected while it synchronized is done', async () => {
      // Arrange
      const user = userEvent.setup();
      let status = 'SYNCHRONIZING';
      mockApi({
        [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway() } },
        [API.targets(GATEWAY_ID)]: () => ({ body: { targets: [{ ...MCP_TARGET, status }] } }),
      });
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}`);
      await user.click(await screen.findByRole('radio', { name: `Select ${MCP_TARGET.name}` }));
      const deleteButton = screen.getAllByRole('button', { name: 'Delete' }).at(-1);
      expect(deleteButton).toBeDisabled();

      // Act
      status = 'FAILED';

      // Assert
      expect(await screen.findByText('Failed')).toBeVisible();
      expect(deleteButton).toBeEnabled();
    });

    it('should keep Edit and Delete disabled while the gateway is being created', async () => {
      // Arrange
      mockApi({
        [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway({ status: 'CREATING' }) } },
        [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
      });

      // Act
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}`);

      // Assert
      expect(await screen.findByText('Creating')).toBeVisible();
      expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
      // The gateway's Delete and the targets table's Delete
      for (const button of screen.getAllByRole('button', { name: 'Delete' })) {
        expect(button).toBeDisabled();
      }
    });
  });
});
