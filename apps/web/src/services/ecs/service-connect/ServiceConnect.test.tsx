import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  clusterApiUrl,
  clusterDetail,
  clusterSummary,
  NO_AUTO_SCALING_ROUTE,
  serviceDetail,
  SUBNET_IDS,
  workloadPickerRoutes,
} from '../clusters/clusters-test-data';
import type { ServiceConnectSettings } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';

type User = ReturnType<typeof userEvent.setup>;
type Routes = Parameters<typeof mockApi>[0];

const CLUSTER = 'dev';
const SERVICE = 'web-svc';
const NAMESPACE_ARN = 'arn:aws:servicediscovery:us-east-1:000000000000:namespace/ns-1';
const CREATE_API_PATH = clusterApiUrl(CLUSTER, '/services');
const SERVICE_API_PATH = clusterApiUrl(CLUSTER, `/services/${SERVICE}`);
const SETTINGS: ServiceConnectSettings = {
  namespace: 'shop',
  endpoints: [
    {
      portName: 'http',
      discoveryName: 'web',
      dnsName: 'web.shop',
      port: 8080,
      hasOtherSettings: false,
    },
  ],
};
const ENDPOINT = SETTINGS.endpoints[0]!;
const OTHER_SETTINGS_TEXT = /^This endpoint has settings without a field here, such as timeouts/;

function routes(serviceConnect: ServiceConnectSettings | null = null, extra: Routes = {}): Routes {
  const detail = serviceDetail(CLUSTER, SERVICE, { serviceConnect });
  return {
    ...workloadPickerRoutes(),
    '/api/ecs/clusters': { body: { clusters: [clusterSummary(CLUSTER)] } },
    [clusterApiUrl(CLUSTER)]: {
      body: { cluster: clusterDetail(CLUSTER, { defaultNamespace: 'shop' }) },
    },
    '/api/ecs/namespaces': {
      body: { namespaces: [{ id: 'ns-1', arn: NAMESPACE_ARN, name: 'shop', type: 'HTTP' }] },
    },
    '/api/ecs/namespace-members?namespace=shop': {
      body: { members: [{ serviceName: 'orders', clusterName: 'prod' }] },
    },
    [SERVICE_API_PATH]: { body: { service: detail } },
    [`${SERVICE_API_PATH}/auto-scaling`]: NO_AUTO_SCALING_ROUTE,
    [`PATCH ${SERVICE_API_PATH}`]: { body: { service: detail } },
    [`POST ${CREATE_API_PATH}`]: { status: 201, body: { service: detail } },
    ...extra,
  };
}

async function openCreateForm(user: User): Promise<void> {
  renderApp(`${ecsPaths.createService(CLUSTER)}?taskDefinition=web:2`);
  await user.type(await screen.findByRole('textbox', { name: 'Service name' }), SERVICE);
  for (const subnetId of SUBNET_IDS) await screen.findByText(subnetId);
  await user.click(screen.getByRole('checkbox', { name: 'Use Service Connect' }));
}

describe('Service Connect', () => {
  describe('Create service', () => {
    it("should offer the first named port in the cluster's namespace", async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes());
      await openCreateForm(user);

      // Act
      await user.click(screen.getByRole('radio', { name: /^Client and server/ }));
      await user.type(screen.getByRole('textbox', { name: 'DNS name 1' }), 'web.internal');
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: SERVICE })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toEqual([
        expect.objectContaining({
          serviceConnect: {
            namespace: 'shop',
            endpoints: [{ portName: 'http', dnsName: 'web.internal', port: 80, isNew: true }],
          },
        }),
      ]);
    });

    it('should say that the default namespace of the cluster is gone', async () => {
      // Arrange
      const user = userEvent.setup();
      const goneArn = `${NAMESPACE_ARN}-gone`;
      mockApi(
        routes(null, {
          [clusterApiUrl(CLUSTER)]: {
            body: { cluster: clusterDetail(CLUSTER, { defaultNamespace: goneArn }) },
          },
        }),
      );

      // Act
      await openCreateForm(user);

      // Assert
      expect(screen.getByRole('combobox', { name: 'Namespace' })).toHaveValue(goneArn);
      expect(
        await screen.findByText('This namespace no longer exists. Choose another one.'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/It will be created/)).not.toBeInTheDocument();
    });

    it('should say that a typed namespace will be created', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes());
      await openCreateForm(user);
      const namespace = screen.getByRole('combobox', { name: 'Namespace' });

      // Act
      await user.clear(namespace);
      await user.click(screen.getByRole('button', { name: 'Create' }));
      expect(await screen.findAllByText('Choose or enter a namespace.')).not.toHaveLength(0);
      await user.type(namespace, 'new-shop');

      // Assert
      expect(
        await screen.findByText('This namespace does not exist yet. It will be created.'),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Create' }));
      expect(await screen.findByRole('heading', { level: 1, name: SERVICE })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toEqual([
        expect.objectContaining({ serviceConnect: { namespace: 'new-shop', endpoints: [] } }),
      ]);
    });
  });

  describe('Update service', () => {
    async function openUpdateForm(): Promise<void> {
      renderApp(ecsPaths.updateService(CLUSTER, SERVICE));
      await screen.findByRole('checkbox', { name: 'Use Service Connect' });
    }

    it('should not send settings that did not change', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes(SETTINGS));
      await openUpdateForm();
      expect(await screen.findByRole('button', { name: /Port alias 1 http$/ })).toBeVisible();

      // Act
      await user.click(screen.getByRole('button', { name: 'Update' }));

      // Assert
      expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)[0]).not.toHaveProperty(
        'serviceConnect',
      );
    });

    it('should update a service whose endpoint has no client alias', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        routes({ ...SETTINGS, endpoints: [{ ...ENDPOINT, dnsName: null, port: null }] }),
      );
      await openUpdateForm();
      const discoveryName = await screen.findByRole('textbox', { name: 'Discovery name 1' });

      // Act
      await user.type(discoveryName, '-2');
      await user.click(screen.getByRole('button', { name: 'Update' }));

      // Assert
      expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)).toEqual([
        expect.objectContaining({
          serviceConnect: {
            namespace: 'shop',
            endpoints: [{ portName: 'http', discoveryName: 'web-2' }],
          },
        }),
      ]);
    });

    it('should send a port that was removed and added again as new', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        routes({ ...SETTINGS, endpoints: [{ ...ENDPOINT, hasOtherSettings: true }] }),
      );
      await openUpdateForm();

      // Act
      await user.click(await screen.findByRole('button', { name: 'Remove http' }));
      await user.click(screen.getByRole('button', { name: 'Add port mapping' }));

      // Assert
      expect(screen.queryByText(OTHER_SETTINGS_TEXT)).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Update' }));
      expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)).toEqual([
        expect.objectContaining({
          serviceConnect: {
            namespace: 'shop',
            endpoints: [{ portName: 'http', port: 80, isNew: true }],
          },
        }),
      ]);
    });

    it.each([
      ['say what goes with another port alias', true, 1],
      ['say nothing when the endpoint has only what the form shows', false, 0],
    ])('should %s', async (_case, hasOtherSettings, count) => {
      // Arrange
      mockApi(routes({ ...SETTINGS, endpoints: [{ ...ENDPOINT, hasOtherSettings }] }));

      // Act
      await openUpdateForm();

      // Assert
      expect(await screen.findByRole('button', { name: /Port alias 1 http$/ })).toBeVisible();
      expect(screen.queryAllByText(OTHER_SETTINGS_TEXT)).toHaveLength(count);
    });

    it('should send null when Service Connect is turned off', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes(SETTINGS));
      await openUpdateForm();

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Use Service Connect' }));
      await user.click(screen.getByRole('button', { name: 'Update' }));

      // Assert
      expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)).toEqual([
        expect.objectContaining({ serviceConnect: null }),
      ]);
    });
  });

  describe('Service Connect tab', () => {
    const TAB_PATH = ecsPaths.service(CLUSTER, SERVICE, 'service-connect');

    it('should show the endpoints and the other services of the namespace', async () => {
      // Arrange: another tool named the namespace by its ARN
      mockApi(
        routes(
          {
            namespace: NAMESPACE_ARN,
            endpoints: [
              { ...ENDPOINT, dnsName: 'web.internal', port: 80 },
              { ...ENDPOINT, portName: 'admin', discoveryName: null, dnsName: null, port: 81 },
            ],
          },
          {
            [`/api/ecs/namespace-members?${new URLSearchParams({ namespace: NAMESPACE_ARN })}`]: {
              body: { members: [{ serviceName: 'orders', clusterName: 'prod' }] },
            },
          },
        ),
      );

      // Act
      renderApp(TAB_PATH);

      // Assert
      expect(await screen.findByText('shop')).toBeInTheDocument();
      expect(screen.getByText('web.internal')).toBeInTheDocument();
      expect(await screen.findByText('admin.shop')).toBeInTheDocument();
      expect(await screen.findByRole('link', { name: 'orders' })).toHaveAttribute(
        'href',
        '/ecs/clusters/prod/services/orders',
      );
    });

    it('should link to Update service while it is turned off', async () => {
      // Arrange
      mockApi(routes());

      // Act
      renderApp(TAB_PATH);

      // Assert
      expect(await screen.findByText('Service Connect is turned off')).toBeInTheDocument();
      const links = screen.getAllByRole('link', { name: 'Update service' });
      expect(links[0]).toHaveAttribute('href', ecsPaths.updateService(CLUSTER, SERVICE));
    });
  });

  describe('default namespace of a cluster', () => {
    it('should send the namespace typed on Create cluster', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        routes(null, {
          'POST /api/ecs/clusters': { status: 201, body: { cluster: clusterDetail(CLUSTER) } },
        }),
      );
      renderApp(ecsPaths.createCluster);

      // Act
      await user.click(await screen.findByRole('button', { name: /^Service Connect defaults/ }));
      await user.type(screen.getByRole('combobox', { name: 'Default namespace' }), 'shop');
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: CLUSTER })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', '/api/ecs/clusters')).toEqual([
        expect.objectContaining({ defaultNamespace: 'shop' }),
      ]);
    });
  });
});
