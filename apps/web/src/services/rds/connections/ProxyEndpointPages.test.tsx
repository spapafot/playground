import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  API,
  createProxy,
  createProxyEndpoint,
  createTarget,
  networkRoutes,
  SUBNET_A,
  SUBNET_B,
  VPC_ID,
} from './connections-test-data';

const PROXY_API = `${API.proxies}/lc-proxy`;
const ENDPOINTS_API = `${PROXY_API}/endpoints`;
const DEFAULT_ENDPOINT = createProxyEndpoint('lc-proxy', {
  isDefault: true,
  targetRole: 'READ_WRITE',
  endpoint: { address: '127.0.0.1', port: 9318 },
});
const READER = createProxyEndpoint('lc-reader');
const CLUSTER_TARGET = createTarget({ type: 'TRACKED_CLUSTER', rdsResourceId: 'lc-apg' });

const GROUPS = ['sg-a', 'sg-b'].map((groupId) => ({
  groupId,
  groupName: `${groupId}-name`,
  description: `${groupId} of the test`,
  vpcId: VPC_ID,
}));

function proxyRoutes(targets = [CLUSTER_TARGET]) {
  return {
    ...networkRoutes,
    [`/api/ec2/network/security-groups?vpcId=${VPC_ID}`]: { body: { securityGroups: GROUPS } },
    [PROXY_API]: { body: { proxy: createProxy('lc-proxy', { securityGroupIds: ['sg-a'] }) } },
    [`${PROXY_API}/target-groups`]: { body: { targetGroups: [] } },
    [`${PROXY_API}/targets`]: { body: { targets } },
    [ENDPOINTS_API]: { body: { endpoints: [DEFAULT_ENDPOINT, READER] } },
    [`${ENDPOINTS_API}/lc-reader`]: { body: { endpoint: READER } },
  };
}

describe('Proxy endpoints', () => {
  describe('on the proxy details page', () => {
    it('should list the endpoints and lock the default one', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(proxyRoutes());
      renderApp('/rds/proxies/lc-proxy');
      const table = await screen.findByRole('table', { name: 'Proxy endpoints' });

      // Act
      await user.click(await within(table).findByRole('radio', { name: 'Select lc-proxy' }));

      // Assert
      expect(within(table).getByText('127.0.0.1:9319')).toBeInTheDocument();
      expect(within(table).getByText('Read only')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Edit proxy endpoint' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should delete the selected endpoint after the confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...proxyRoutes(),
        [`DELETE ${ENDPOINTS_API}/lc-reader`]: { status: 204, body: null },
      });
      renderApp('/rds/proxies/lc-proxy');
      const table = await screen.findByRole('table', { name: 'Proxy endpoints' });
      await user.click(await within(table).findByRole('radio', { name: 'Select lc-reader' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete proxy endpoint' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete lc-reader?' });
      await user.type(within(dialog).getByRole('textbox'), 'delete me');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText('Successfully deleted proxy endpoint lc-reader.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', `${ENDPOINTS_API}/lc-reader`)).toHaveLength(1);
    });
  });

  describe('create', () => {
    it('should create an endpoint in the network of the proxy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...proxyRoutes(),
        [`POST ${ENDPOINTS_API}`]: { status: 201, body: { endpoint: READER } },
      });
      renderApp('/rds/proxies/lc-proxy/endpoints/create');
      await user.type(
        await screen.findByRole('textbox', { name: 'Proxy endpoint name' }),
        'lc-reader',
      );
      await user.click(screen.getByRole('radio', { name: /^Read only/ }));
      await screen.findByText(SUBNET_A);

      expect(screen.getByRole('button', { name: `Remove ${SUBNET_A}` })).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Create proxy endpoint' }));

      // Assert
      expect(
        await screen.findByText('Successfully created proxy endpoint lc-reader.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', ENDPOINTS_API)).toEqual([
        {
          name: 'lc-reader',
          targetRole: 'READ_ONLY',
          subnetIds: [SUBNET_A, SUBNET_B],
          securityGroupIds: ['sg-a'],
        },
      ]);
    });

    it('should not offer a read-only endpoint for a DB instance', async () => {
      // Arrange
      mockApi(proxyRoutes([createTarget()]));

      // Act
      renderApp('/rds/proxies/lc-proxy/endpoints/create');

      // Assert
      await waitFor(() => expect(screen.getByRole('radio', { name: /^Read only/ })).toBeDisabled());
      expect(
        screen.getByText('The proxy connects to a DB instance, which has no reader.'),
      ).toBeInTheDocument();
    });

    it('should ask for a name before it sends anything', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(proxyRoutes());
      renderApp('/rds/proxies/lc-proxy/endpoints/create');

      // Act
      await user.click(await screen.findByRole('button', { name: 'Create proxy endpoint' }));

      // Assert
      expect(await screen.findByText('Enter a proxy endpoint name.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', ENDPOINTS_API)).toHaveLength(0);
    });
  });

  describe('details', () => {
    it('should send only the new name and open the renamed endpoint', async () => {
      // Arrange
      const user = userEvent.setup();
      const renamed = createProxyEndpoint('lc-analytics');
      const fetchMock = mockApi({
        ...proxyRoutes(),
        [`PATCH ${ENDPOINTS_API}/lc-reader`]: { body: { endpoint: renamed } },
        [`${ENDPOINTS_API}/lc-analytics`]: { body: { endpoint: renamed } },
      });
      renderApp('/rds/proxies/lc-proxy/endpoints/lc-reader');
      await user.click(await screen.findByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit proxy endpoint' });
      const name = await within(dialog).findByRole('textbox', { name: 'Proxy endpoint name' });
      await user.clear(name);
      await user.type(name, 'lc-analytics');

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByRole('heading', { name: 'lc-analytics', level: 1 }),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', `${ENDPOINTS_API}/lc-reader`)).toEqual([
        { newName: 'lc-analytics' },
      ]);
    });

    it('should show a refused save inside the dialog', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...proxyRoutes(),
        [`PATCH ${ENDPOINTS_API}/lc-reader`]: {
          status: 409,
          body: errorBody('DBProxyEndpointAlreadyExistsFault', 'The name is taken.'),
        },
      });
      renderApp('/rds/proxies/lc-proxy/endpoints/lc-reader');
      await user.click(await screen.findByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit proxy endpoint' });
      await user.type(
        await within(dialog).findByRole('textbox', { name: 'Proxy endpoint name' }),
        '2',
      );

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await within(dialog).findByText('The name is taken.')).toBeInTheDocument();
    });

    it('should not take away the last security group', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(proxyRoutes());
      renderApp('/rds/proxies/lc-proxy/endpoints/lc-reader');
      await user.click(await screen.findByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit proxy endpoint' });

      // Act
      await user.click(await within(dialog).findByRole('button', { name: 'Remove sg-a-name' }));
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(within(dialog).getByText('Choose at least one security group.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', `${ENDPOINTS_API}/lc-reader`)).toHaveLength(0);
    });

    it('should send nothing when nothing was changed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(proxyRoutes());
      renderApp('/rds/proxies/lc-proxy/endpoints/lc-reader');
      await user.click(await screen.findByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
      const dialog = await screen.findByRole('dialog', { name: 'Edit proxy endpoint' });
      await within(dialog).findByRole('textbox', { name: 'Proxy endpoint name' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

      // Assert
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(getRequestBodies(fetchMock, 'PATCH', `${ENDPOINTS_API}/lc-reader`)).toHaveLength(0);
    });

    it('should say when the endpoint does not exist', async () => {
      // Arrange
      mockApi({
        ...proxyRoutes(),
        [`${ENDPOINTS_API}/lc-gone`]: {
          status: 404,
          body: errorBody('DBProxyEndpointNotFoundFault', 'Not found.'),
        },
      });

      // Act
      renderApp('/rds/proxies/lc-proxy/endpoints/lc-gone');

      // Assert
      expect(await screen.findByText('Proxy endpoint not found')).toBeInTheDocument();
    });
  });
});
