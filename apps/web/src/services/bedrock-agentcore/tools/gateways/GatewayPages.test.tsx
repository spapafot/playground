import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import type { JwtAuthorizer } from '../../components/jwt-authorizer';
import {
  API,
  gateway,
  GATEWAY_ID,
  MCP_TARGET_ID,
  SERVICE_ROLES,
  targetSummary,
} from '../tools-test-data';

const DISCOVERY_URL = 'https://issuer.example.com/.well-known/openid-configuration';
const JWT: JwtAuthorizer = {
  discoveryUrl: DISCOVERY_URL,
  allowedAudiences: [],
  allowedClients: [],
  allowedScopes: [],
  customClaims: [],
  allowedGateways: [],
  advertisedScopeMapping: {},
};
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

    it('should show in the dialog why a gateway with targets is not deleted', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [API.gateways]: { body: { gateways: [gateway()] } },
        [`DELETE ${API.gateway(GATEWAY_ID)}`]: {
          status: 409,
          body: errorBody('ConflictException', 'Gateway has targets associated with it.'),
        },
      });
      renderApp('/bedrock-agentcore/gateways');
      await user.click(await screen.findByRole('radio', { name: 'Select lc-agentcore-tools-gw' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Delete lc-agentcore-tools-gw?' }),
      );

      // Act
      await user.type(dialog.getByRole('textbox'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await dialog.findByText('Gateway has targets associated with it.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', API.gateway(GATEWAY_ID))).toHaveLength(1);
    });

    it('should delete a gateway after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [API.gateways]: () => ({ body: { gateways: isDeleted ? [] : [gateway()] } }),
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
      expect(
        screen.getByText('Enter allowed audiences, allowed clients or allowed scopes.'),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(0);
      expect(getRequestBodies(fetchMock, 'POST', API.gateways)).toHaveLength(0);
    });

    it('should create the service role, then a JWT gateway, and open it', async () => {
      // Arrange
      const user = userEvent.setup();
      const created = gateway({
        authorizerType: 'CUSTOM_JWT',
        roleArn: NEW_ROLE_ARN,
        jwt: { ...JWT, allowedClients: ['a', 'b'] },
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
            allowedScopes: [],
            customClaims: [],
            allowedGateways: [],
            advertisedScopeMapping: {},
          },
          tags: {},
        },
      ]);
      expect(await screen.findByText('JSON Web Tokens (JWT)')).toBeVisible();
    });

    it('should delete the new service role again when the create is refused', async () => {
      // Arrange
      const user = userEvent.setup();
      const created = gateway({ roleArn: NEW_ROLE_ARN });
      const roleName = 'AmazonBedrockAgentCoreGatewayRole_ab12';
      const deleteRole = `${API.serviceRoles}/${roleName}`;
      let gatewayCreates = 0;
      const fetchMock = mockApi({
        [`POST ${API.serviceRoles}`]: {
          status: 201,
          body: {
            role: { name: roleName, arn: NEW_ROLE_ARN, servicePrincipals: [], createdAt: null },
            created: true,
          },
        },
        [`${deleteRole}/usage`]: { body: { inUse: false } },
        [`DELETE ${deleteRole}`]: { status: 204 },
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

      // Act
      await user.click(screen.getByRole('button', { name: 'Create gateway' }));
      expect(await screen.findByText('Gateway already exists')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'DELETE', deleteRole)).toHaveLength(1);
      await user.click(screen.getByRole('button', { name: 'Create gateway' }));

      // Assert: the second try makes the role again
      expect(await screen.findByText('Gateway lc-agentcore-tools-gw created.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', API.serviceRoles)).toHaveLength(2);
      expect(getRequestBodies(fetchMock, 'DELETE', deleteRole)).toHaveLength(1);
    });
  });

  describe('EditGatewayPage', () => {
    const PAGE = `/bedrock-agentcore/gateways/${GATEWAY_ID}/edit`;
    const UPDATE = `PATCH ${API.gateway(GATEWAY_ID)}`;
    const TEAM_CLAIM = {
      name: 'team',
      valueType: 'STRING',
      operator: 'EQUALS',
      values: ['support'],
    };
    const jwtGateway = (changes: Partial<JwtAuthorizer> = {}) =>
      gateway({
        authorizerType: 'CUSTOM_JWT',
        jwt: {
          ...JWT,
          allowedClients: ['client-1'],
          customClaims: [TEAM_CLAIM],
          ...changes,
        },
      });
    const OTHER_ROUTES = {
      [API.serviceRoles]: { body: SERVICE_ROLES },
      [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
    };

    it('should keep the name and send only the new description', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...OTHER_ROUTES,
        [API.gateway(GATEWAY_ID)]: { body: { gateway: jwtGateway() } },
        [UPDATE]: { body: { gateway: jwtGateway() } },
      });
      renderApp(PAGE);
      const name = await screen.findByPlaceholderText('Enter gateway name');
      const description = screen.getByPlaceholderText('Enter description');
      await user.clear(description);
      await user.type(description, 'Updated');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(name).toBeDisabled();
      expect(await screen.findByText('Gateway lc-agentcore-tools-gw updated.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.gateway(GATEWAY_ID))).toEqual([
        { description: 'Updated' },
      ]);
    });

    it('should send nothing when nothing was changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...OTHER_ROUTES,
        [API.gateway(GATEWAY_ID)]: { body: { gateway: gateway({ authorizerType: 'NONE' }) } },
      });
      renderApp(PAGE);
      expect(await screen.findByRole('radio', { name: 'No authorization' })).toBeChecked();

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByRole('heading', { name: 'Gateway details' })).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.gateway(GATEWAY_ID))).toHaveLength(0);
    });

    it('should keep the authorization as it is shown when a part was changed elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const before = jwtGateway();
      const after = jwtGateway({
        allowedAudiences: ['web'],
        customClaims: [{ ...TEAM_CLAIM, values: ['sales'] }],
      });
      const fetchMock = mockApi({
        ...OTHER_ROUTES,
        ...changedElsewhere({
          read: API.gateway(GATEWAY_ID),
          save: UPDATE,
          before: { gateway: before },
          after: { gateway: after },
          saved: { status: 200, body: { gateway: after } },
        }),
      });
      renderApp(PAGE);
      const scopes = await screen.findByPlaceholderText('Enter scopes');
      expect(
        screen.getByText(/A token must also have these claims: team equals support/),
      ).toBeVisible();
      await user.type(scopes, 'read');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(
        await screen.findByText('The gateway changed since you opened this page'),
      ).toBeVisible();
      expect(screen.getByText('Allowed audiences: web')).toBeVisible();
      expect(screen.getByText('Required claims: team equals sales')).toBeVisible();
      expect(scopes).toHaveValue('read');
      expect(screen.getByPlaceholderText('Enter audiences')).toHaveValue('');
      expect(
        screen.getByText(/A token must also have these claims: team equals support/),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Gateway lc-agentcore-tools-gw updated.')).toBeVisible();
      const authorizer = {
        type: 'CUSTOM_JWT',
        discoveryUrl: DISCOVERY_URL,
        allowedAudiences: [],
        allowedClients: ['client-1'],
        allowedScopes: ['read'],
        customClaims: [TEAM_CLAIM],
        allowedGateways: [],
        advertisedScopeMapping: {},
      };
      expect(getRequestBodies(fetchMock, 'PATCH', API.gateway(GATEWAY_ID))).toEqual([
        { authorizer, loaded: { authorizerType: 'CUSTOM_JWT', jwt: before.jwt } },
        { authorizer, loaded: { authorizerType: 'CUSTOM_JWT', jwt: after.jwt } },
      ]);
    });

    it('should save the typed authorization with its claims although it was switched off elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const after = gateway();
      const fetchMock = mockApi({
        ...OTHER_ROUTES,
        ...changedElsewhere({
          read: API.gateway(GATEWAY_ID),
          save: UPDATE,
          before: { gateway: jwtGateway() },
          after: { gateway: after },
          saved: { status: 200, body: { gateway: after } },
        }),
      });
      renderApp(PAGE);
      await user.type(await screen.findByPlaceholderText('Enter scopes'), 'read');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText('Inbound Auth: IAM permissions')).toBeVisible();
      expect(screen.getByPlaceholderText('Enter scopes')).toHaveValue('read');
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      await screen.findByText('Gateway lc-agentcore-tools-gw updated.');
      expect(getRequestBodies(fetchMock, 'PATCH', API.gateway(GATEWAY_ID)).at(-1)).toEqual({
        authorizer: {
          type: 'CUSTOM_JWT',
          discoveryUrl: DISCOVERY_URL,
          allowedAudiences: [],
          allowedClients: ['client-1'],
          allowedScopes: ['read'],
          customClaims: [TEAM_CLAIM],
          allowedGateways: [],
          advertisedScopeMapping: {},
        },
        loaded: { authorizerType: 'AWS_IAM', jwt: null },
      });
    });
  });

  describe('GatewayDetailsPage', () => {
    it('should start a consent portal for a gateway with JSON Web Tokens only', async () => {
      // Arrange
      const user = userEvent.setup();
      let stored = gateway();
      mockApi({
        [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
        [API.gateways]: () => ({ body: { gateways: [stored] } }),
        [API.gateway(GATEWAY_ID)]: () => ({ body: { gateway: stored } }),
      });
      const { unmount } = renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}`);
      await screen.findByRole('heading', { name: 'Inbound Auth' });
      expect(screen.getByRole('button', { name: 'Create consent portal' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      unmount();
      stored = gateway({ authorizerType: 'CUSTOM_JWT' });

      // Act
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}`);
      await screen.findByText('JSON Web Tokens (JWT)');
      await user.click(screen.getByRole('button', { name: 'Create consent portal' }));

      // Assert
      expect(
        await screen.findByRole('button', { name: /^Gateway lc-agentcore-tools-gw/ }),
      ).toBeVisible();
    });

    it('should link to the policy engine of the gateway', async () => {
      const arn =
        'arn:aws:bedrock-agentcore:us-east-1:000000000000:policy-engine/lc_shop-abcdefghij';
      mockApi({
        [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
        [API.gateway(GATEWAY_ID)]: {
          body: { gateway: gateway({ policyEngine: { arn, mode: 'LOG_ONLY' } }) },
        },
      });
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}`);
      expect(await screen.findByRole('link', { name: 'lc_shop-abcdefghij' })).toHaveAttribute(
        'href',
        '/bedrock-agentcore/policy/lc_shop-abcdefghij',
      );
      expect(screen.getByText('Log only')).toBeVisible();
      expect(screen.getByText(/enforces none of them/)).toBeVisible();
    });

    it('should take away a policy engine that was deleted', async () => {
      // Arrange
      const user = userEvent.setup();
      const id = 'lc_gone-abcdefghij';
      const policyEngine = {
        arn: `arn:aws:bedrock-agentcore:us-east-1:000000000000:policy-engine/${id}`,
        mode: 'ENFORCE',
      } as const;
      let stored = gateway({ policyEngine });
      const fetchMock = mockApi({
        [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
        [API.gateway(GATEWAY_ID)]: () => ({ body: { gateway: stored } }),
        [`/api/bedrock-agentcore/policy-engines/${id}`]: lateRoute({
          status: 404,
          body: errorBody('ResourceNotFoundException', 'Policy engine not found'),
        }),
        // The new gateway takes the section away, and the dialog with it, before the save is done
        [`PATCH ${API.gateway(GATEWAY_ID)}`]: () => {
          stored = gateway();
          return { body: { gateway: stored } };
        },
      });
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}`);
      expect(await screen.findByText(`${id} (deleted)`)).toBeVisible();

      // Act
      await user.click(screen.getByRole('button', { name: 'Disassociate policy engine' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Disassociate gateway' }));
      expect(dialog.getByText(/The policy engine itself was deleted/)).toBeVisible();
      await user.click(dialog.getByRole('button', { name: 'Disassociate' }));

      // Assert
      expect(
        await screen.findByText(
          `Gateway lc-agentcore-tools-gw no longer uses policy engine ${id}.`,
        ),
      ).toBeVisible();
      expect(getRequestBodies(fetchMock, 'PATCH', API.gateway(GATEWAY_ID))).toEqual([
        { policyEngine: null, loaded: { policyEngine } },
      ]);
    });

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
      const synchronize = screen.getByRole('button', { name: 'Sync' });
      const lambdaDisabled = synchronize.hasAttribute('disabled');
      await user.click(screen.getByRole('radio', { name: 'Select lc-agentcore-tools-mcp' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Sync' }));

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
      await user.click(screen.getByRole('button', { name: 'Delete target' }));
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
      const deleteButton = screen.getByRole('button', { name: 'Delete target' });
      expect(deleteButton).toBeDisabled();

      // Act
      status = 'FAILED';

      // Assert
      expect(await screen.findByText('Failed')).toBeVisible();
      expect(deleteButton).toBeEnabled();
    });

    it('should keep every change disabled while the gateway is being created', async () => {
      // Arrange
      mockApi({
        [API.gateway(GATEWAY_ID)]: {
          body: {
            gateway: gateway({ status: 'CREATING', authorizerType: 'CUSTOM_JWT' }),
          },
        },
        [API.targets(GATEWAY_ID)]: { body: { targets: [] } },
      });

      // Act
      renderApp(`/bedrock-agentcore/gateways/${GATEWAY_ID}`);

      // Assert
      expect(await screen.findByText('Creating')).toBeVisible();
      // A button with a reason stays reachable for the keyboard
      expect(screen.getByRole('button', { name: 'Create consent portal' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      for (const name of [
        'Edit gateway details',
        'Edit inbound auth',
        'Delete',
        'Edit target',
        'Delete target',
      ]) {
        expect(screen.getByRole('button', { name })).toBeDisabled();
      }
    });
  });
});
