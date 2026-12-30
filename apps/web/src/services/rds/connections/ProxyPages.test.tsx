import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  API,
  createCluster,
  createInstance,
  createProxy,
  createSecret,
  createTarget,
  createTargetGroup,
  networkRoutes,
  openSelect,
  ROLE_ARN,
  SUBNET_A,
  SUBNET_B,
} from './connections-test-data';

const SECRET = createSecret('lc-pg-secret');
const PROXY_API = `${API.proxies}/lc-proxy`;

describe('Proxies', () => {
  describe('list', () => {
    it('should show the captured empty state and columns', async () => {
      // Arrange
      mockApi({ [API.proxies]: { body: { proxies: [] } } });

      // Act
      renderApp('/rds/proxies');

      // Assert
      expect(await screen.findByText('No proxies')).toBeInTheDocument();
      expect(screen.getByText("You don't have any proxies.")).toBeInTheDocument();
      for (const header of ['Proxy identifier', 'Status', 'Engine family']) {
        expect(screen.getByRole('columnheader', { name: new RegExp(header) })).toBeInTheDocument();
      }
      expect(screen.getByPlaceholderText('Filter by proxies')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Actions' })).toBeDisabled();
    });

    it('should list a proxy with its engine family', async () => {
      mockApi({ [API.proxies]: { body: { proxies: [createProxy('lc-proxy')] } } });

      renderApp('/rds/proxies');

      expect(await screen.findByRole('link', { name: 'lc-proxy' })).toBeInTheDocument();
      expect(screen.getByText('PostgreSQL')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Proxies/ })).toHaveTextContent('(1)');
    });
  });

  describe('create', () => {
    it('should create a proxy for a PostgreSQL instance with a new role', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...networkRoutes,
        [API.instances]: {
          body: {
            instances: [
              createInstance('lc-pg'),
              createInstance('lc-my', { engine: 'mysql' }),
              createInstance('lc-apg-1', { engine: 'aurora-postgresql', clusterId: 'lc-apg' }),
            ],
          },
        },
        [API.clusters]: { body: { clusters: [createCluster('lc-apg')] } },
        [API.proxySecrets]: { body: { secrets: [SECRET] } },
        [`POST ${API.proxies}`]: { status: 201, body: { proxy: createProxy('lc-proxy') } },
        [API.proxies]: { body: { proxies: [createProxy('lc-proxy')] } },
      });
      renderApp('/rds/proxies/create');
      await user.type(await screen.findByRole('textbox', { name: /Proxy identifier/ }), 'lc-proxy');
      const databases = await openSelect(user, /^Database/);
      expect(databases.queryByRole('option', { name: /lc-my/ })).not.toBeInTheDocument();
      expect(databases.queryByRole('option', { name: /lc-apg-1/ })).not.toBeInTheDocument();
      await user.click(databases.getByRole('option', { name: /lc-pg/ }));
      await user.click(
        await openSelect(user, /Secrets Manager secrets/).then((list) =>
          list.getByRole('option', { name: /lc-pg-secret/ }),
        ),
      );
      await user.keyboard('{Escape}');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create proxy' }));

      // Assert
      expect(await screen.findByText(/Successfully created proxy lc-proxy\./)).toBeInTheDocument();
      const [body] = getRequestBodies(fetchMock, 'POST', API.proxies) as Record<string, unknown>[];
      expect(body).toMatchObject({
        name: 'lc-proxy',
        engineFamily: 'POSTGRESQL',
        idleClientTimeout: 1800,
        requireTls: true,
        role: { mode: 'new', roleName: expect.stringMatching(/^rds-proxy-role-\d+$/) },
        secretArns: [SECRET.arn],
        clientPasswordAuthType: 'POSTGRES_SCRAM_SHA_256',
        iamAuth: 'DISABLED',
        subnetIds: [SUBNET_A, SUBNET_B],
        target: { kind: 'instance', id: 'lc-pg' },
        connectionPool: {},
      });
    });

    it('should refuse a form without a database or secrets', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...networkRoutes,
        [API.instances]: { body: { instances: [] } },
        [API.clusters]: { body: { clusters: [] } },
        [API.proxySecrets]: { body: { secrets: [] } },
      });
      renderApp('/rds/proxies/create');
      await user.type(await screen.findByRole('textbox', { name: /Proxy identifier/ }), 'lc--bad');

      await user.click(screen.getByRole('button', { name: 'Create proxy' }));

      expect(await screen.findByText('Choose a database.')).toBeInTheDocument();
      expect(screen.getByText('Choose at least one secret.')).toBeInTheDocument();
      expect(screen.getByText(/must start with a letter/)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', API.proxies)).toHaveLength(0);
    });
  });

  describe('details', () => {
    it('should show the dialable endpoint and the target health', async () => {
      mockApi({
        [PROXY_API]: { body: { proxy: createProxy('lc-proxy') } },
        [`${PROXY_API}/endpoints`]: { body: { endpoints: [] } },
        [`${PROXY_API}/target-groups`]: { body: { targetGroups: [createTargetGroup()] } },
        [`${PROXY_API}/targets`]: {
          body: {
            targets: [
              createTarget({
                state: 'UNAVAILABLE',
                reason: 'AUTH_FAILURE',
                description: "The proxy's IAM role is not authorized to retrieve the secret.",
              }),
            ],
          },
        },
        [`/api/rds/tags?resourceArn=${encodeURIComponent(createProxy('lc-proxy').arn)}`]: {
          body: { tags: [{ key: 'team', value: 'data' }] },
        },
      });

      renderApp('/rds/proxies/lc-proxy');

      expect(
        await screen.findByRole('heading', { name: 'lc-proxy', level: 1 }),
      ).toBeInTheDocument();
      expect(screen.getByText('127.0.0.1:9318')).toBeInTheDocument();
      expect(await screen.findByText('Auth failure')).toBeInTheDocument();
      expect(screen.getByText('Unavailable')).toBeInTheDocument();
      expect(screen.getByText('100%')).toBeInTheDocument();
      expect(await screen.findByText('team')).toBeInTheDocument();
    });

    it('should delete the proxy after the typed confirmation', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [PROXY_API]: { body: { proxy: createProxy('lc-proxy') } },
        [`${PROXY_API}/target-groups`]: { body: { targetGroups: [createTargetGroup()] } },
        [`${PROXY_API}/targets`]: { body: { targets: [createTarget()] } },
        [`DELETE ${PROXY_API}`]: { status: 204 },
        [API.proxies]: { body: { proxies: [] } },
      });
      renderApp('/rds/proxies/lc-proxy');
      await user.click(await screen.findByRole('button', { name: 'Delete' }));
      const dialog = screen.getByRole('dialog', { name: 'Delete lc-proxy?' });

      await user.type(within(dialog).getByRole('textbox'), 'delete me');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('Successfully deleted proxy lc-proxy.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', PROXY_API)).toHaveLength(1);
    });
  });

  describe('modify', () => {
    it('should send only the changed proxy settings and the pool', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [PROXY_API]: { body: { proxy: createProxy('lc-proxy') } },
        [`${PROXY_API}/target-groups`]: { body: { targetGroups: [createTargetGroup()] } },
        [`${PROXY_API}/targets`]: { body: { targets: [createTarget()] } },
        [API.proxySecrets]: { body: { secrets: [SECRET] } },
        [API.proxyRoles]: {
          body: {
            roles: [
              { name: 'lc-proxy-role', arn: ROLE_ARN, servicePrincipals: [], createdAt: null },
            ],
          },
        },
        [`PATCH ${PROXY_API}`]: { body: { proxy: createProxy('lc-proxy') } },
      });
      renderApp('/rds/proxies/lc-proxy/edit');
      await user.click(
        await screen.findByRole('checkbox', { name: /Require Transport Layer Security/ }),
      );
      const maxConnections = screen.getByRole('spinbutton', {
        name: /Connection pool maximum connections/,
      });
      await user.clear(maxConnections);
      await user.type(maxConnections, '80');

      // Act
      await user.click(screen.getByRole('button', { name: 'Modify proxy' }));

      // Assert
      expect(await screen.findByText('Successfully modified proxy lc-proxy.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', PROXY_API)).toEqual([
        {
          requireTls: false,
          connectionPool: { maxConnectionsPercent: 80 },
          loaded: {
            secretArns: [SECRET.arn],
            securityGroupIds: [],
            poolShares: { maxConnectionsPercent: 100, maxIdleConnectionsPercent: 50 },
          },
        },
      ]);
      await waitFor(() =>
        expect(screen.getByRole('heading', { name: 'lc-proxy', level: 1 })).toBeInTheDocument(),
      );
    });

    it('should name the stored shares before a second save replaces both', async () => {
      // Arrange
      const user = userEvent.setup();
      const shares = { maxConnectionsPercent: 60, maxIdleConnectionsPercent: 10 };
      const fetchMock = mockApi({
        [PROXY_API]: { body: { proxy: createProxy('lc-proxy') } },
        ...changedElsewhere({
          read: `${PROXY_API}/target-groups`,
          save: `PATCH ${PROXY_API}`,
          before: { targetGroups: [createTargetGroup()] },
          after: { targetGroups: [{ ...createTargetGroup(), ...shares }] },
          saved: { body: { proxy: createProxy('lc-proxy') } },
        }),
        [`${PROXY_API}/targets`]: { body: { targets: [] } },
        [API.proxySecrets]: { body: { secrets: [SECRET] } },
        [API.proxyRoles]: { body: { roles: [] } },
      });
      renderApp('/rds/proxies/lc-proxy/edit');
      const maxConnections = await screen.findByRole('spinbutton', {
        name: /Connection pool maximum connections/,
      });
      await user.clear(maxConnections);
      await user.type(maxConnections, '80');

      // Act
      await user.click(screen.getByRole('button', { name: 'Modify proxy' }));
      await screen.findByText('Connection pool maximum connections: 60%');
      const alert = screen.getByText('Maximum idle connections: 10%');
      await user.click(screen.getByRole('button', { name: 'Modify proxy' }));

      // Assert
      expect(alert).toBeInTheDocument();
      expect(await screen.findByText('Successfully modified proxy lc-proxy.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', PROXY_API)[1]).toEqual({
        connectionPool: { maxConnectionsPercent: 80, maxIdleConnectionsPercent: 50 },
        loaded: expect.objectContaining({ poolShares: shares }),
      });
    });

    it('should not take away the last security group, and show why in the closed section', async () => {
      // Arrange
      const user = userEvent.setup();
      const proxy = createProxy('lc-proxy', { securityGroupIds: ['sg-a'] });
      const fetchMock = mockApi({
        [PROXY_API]: { body: { proxy } },
        [`${PROXY_API}/target-groups`]: { body: { targetGroups: [createTargetGroup()] } },
        [`${PROXY_API}/targets`]: { body: { targets: [] } },
        [API.proxySecrets]: { body: { secrets: [SECRET] } },
        [API.proxyRoles]: { body: { roles: [] } },
      });
      renderApp('/rds/proxies/lc-proxy/edit');
      const section = await screen.findByRole('button', {
        name: 'Additional connectivity configuration',
      });
      await user.click(section);
      await user.click(await screen.findByRole('button', { name: 'Remove sg-a' }));
      await user.click(section);

      // Act
      await user.click(screen.getByRole('button', { name: 'Modify proxy' }));

      // Assert
      expect(screen.getByText('Choose at least one security group.')).toBeInTheDocument();
      expect(section).toHaveAttribute('aria-expanded', 'true');
      expect(getRequestBodies(fetchMock, 'PATCH', PROXY_API)).toHaveLength(0);
    });

    it('should open the closed section with a wrong share, also while it is corrected', async () => {
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [PROXY_API]: { body: { proxy: createProxy('lc-proxy') } },
        [`${PROXY_API}/target-groups`]: { body: { targetGroups: [createTargetGroup()] } },
        [`${PROXY_API}/targets`]: { body: { targets: [] } },
        [API.proxySecrets]: { body: { secrets: [SECRET] } },
        [API.proxyRoles]: { body: { roles: [] } },
      });
      renderApp('/rds/proxies/lc-proxy/edit');
      const section = await screen.findByRole('button', {
        name: 'Additional target group configuration',
      });
      await user.click(section);
      const idle = screen.getByRole('spinbutton', { name: /Maximum idle connections/ });
      await user.clear(idle);
      await user.type(idle, '500');
      await user.click(section);
      expect(section).toHaveAttribute('aria-expanded', 'false');

      await user.click(screen.getByRole('button', { name: 'Modify proxy' }));
      expect(section).toHaveAttribute('aria-expanded', 'true');
      expect(getRequestBodies(fetchMock, 'PATCH', PROXY_API)).toHaveLength(0);

      await user.type(idle, '{Backspace}');
      expect(section).toHaveAttribute('aria-expanded', 'true');
    });

    it('should modify a proxy that has no role and no secret', async () => {
      // Arrange
      const user = userEvent.setup();
      const proxy = createProxy('lc-proxy', { roleArn: null, auth: [] });
      const fetchMock = mockApi({
        [PROXY_API]: { body: { proxy } },
        [`${PROXY_API}/target-groups`]: { body: { targetGroups: [createTargetGroup()] } },
        [`${PROXY_API}/targets`]: { body: { targets: [] } },
        [API.proxySecrets]: { body: { secrets: [SECRET] } },
        [API.proxyRoles]: { body: { roles: [] } },
        [`PATCH ${PROXY_API}`]: { body: { proxy } },
      });
      renderApp('/rds/proxies/lc-proxy/edit');
      await user.click(
        await screen.findByRole('checkbox', { name: /Require Transport Layer Security/ }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Modify proxy' }));

      // Assert
      expect(await screen.findByText('Successfully modified proxy lc-proxy.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', PROXY_API)).toEqual([
        {
          requireTls: false,
          loaded: expect.objectContaining({ secretArns: [], securityGroupIds: [] }),
        },
      ]);
    });
  });
});
