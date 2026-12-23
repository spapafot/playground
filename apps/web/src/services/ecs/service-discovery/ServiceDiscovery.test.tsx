import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  clusterApiUrl,
  clusterDetail,
  clusterSummary,
  NO_AUTO_SCALING_ROUTE,
  serviceDetail,
  SUBNET_IDS,
  VPC_ID,
  workloadPickerRoutes,
} from '../clusters/clusters-test-data';
import type { ServiceDiscoverySettings } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';

type User = ReturnType<typeof userEvent.setup>;
type Routes = Parameters<typeof mockApi>[0];

const CLUSTER = 'dev';
const SERVICE = 'web-svc';
const CREATE_API_PATH = clusterApiUrl(CLUSTER, '/services');
const SERVICE_API_PATH = clusterApiUrl(CLUSTER, `/services/${SERVICE}`);
const SETTINGS: ServiceDiscoverySettings = {
  serviceId: 'srv-1',
  containerName: 'web',
  containerPort: 80,
};
const DISCOVERY_SERVICE = {
  id: 'srv-1',
  arn: 'arn:srv-1',
  name: 'web',
  namespaceName: 'shop.local',
  recordTypes: ['SRV'],
  ttlSeconds: 15,
};

function routes(
  serviceDiscovery: ServiceDiscoverySettings | null = null,
  extra: Routes = {},
): Routes {
  const detail = serviceDetail(CLUSTER, SERVICE, { serviceDiscovery });
  return {
    ...workloadPickerRoutes(),
    '/api/ecs/clusters': { body: { clusters: [clusterSummary(CLUSTER)] } },
    [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } },
    '/api/ecs/namespaces': {
      body: {
        namespaces: [
          { id: 'ns-1', arn: 'arn:ns-1', name: 'shop.local', type: 'DNS_PRIVATE' },
          { id: 'ns-2', arn: 'arn:ns-2', name: 'shop-api', type: 'HTTP' },
        ],
      },
    },
    '/api/ecs/discovery-services': { body: { discoveryServices: [DISCOVERY_SERVICE] } },
    '/api/ecs/discovery-services/srv-1': {
      body: { discoveryService: { ...DISCOVERY_SERVICE, instances: [] } },
    },
    [SERVICE_API_PATH]: { body: { service: detail } },
    [`${SERVICE_API_PATH}/auto-scaling`]: NO_AUTO_SCALING_ROUTE,
    [`PATCH ${SERVICE_API_PATH}`]: { body: { service: detail } },
    [`POST ${CREATE_API_PATH}`]: { status: 201, body: { service: detail } },
    ...extra,
  };
}

const NAME_TAKEN = {
  status: 409,
  body: errorBody('DiscoveryServiceAlreadyExistsException', 'The namespace has it.'),
};

/** The API refused the name, which the field says until the user changes it. */
async function expectTakenNameAtField(user: User): Promise<void> {
  const nameInput = screen.getByRole('textbox', { name: 'Service discovery name' });
  await waitFor(() =>
    expect(nameInput).toHaveAccessibleDescription(
      /shop\.local already has a service with this name/,
    ),
  );
  await waitFor(() => expect(nameInput).toHaveFocus());
  expect(screen.queryByText(/^Failed to/)).not.toBeInTheDocument();
  await user.type(nameInput, '-2');
  expect(nameInput).not.toHaveAccessibleDescription(/already has/);
}

async function openCreateForm(user: User): Promise<void> {
  renderApp(`${ecsPaths.createService(CLUSTER)}?taskDefinition=web:2`);
  await user.type(await screen.findByRole('textbox', { name: 'Service name' }), SERVICE);
  for (const subnetId of SUBNET_IDS) await screen.findByText(subnetId);
  await user.click(screen.getByRole('checkbox', { name: 'Use service discovery' }));
}

describe('Service discovery', () => {
  describe('Create service', () => {
    it('should send a new Cloud Map service named after the service', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes());
      await openCreateForm(user);
      const namespace = screen.getByRole('combobox', { name: 'DNS namespace' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Create' }));
      expect(await screen.findAllByText('Choose or enter a namespace.')).not.toHaveLength(0);
      await user.type(namespace, 'shop.local');
      expect(screen.getByText(`DNS name: ${SERVICE}.shop.local`)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: SERVICE })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toEqual([
        expect.objectContaining({
          serviceDiscovery: {
            service: {
              type: 'new',
              name: SERVICE,
              namespace: 'shop.local',
              vpcId: VPC_ID,
              recordType: 'A',
              ttlSeconds: 15,
            },
          },
        }),
      ]);
    });

    it('should show at the service discovery name that it is taken', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(routes(null, { [`POST ${CREATE_API_PATH}`]: NAME_TAKEN }));
      await openCreateForm(user);
      await user.type(screen.getByRole('combobox', { name: 'DNS namespace' }), 'shop.local');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      await expectTakenNameAtField(user);
    });

    it('should offer DNS namespaces only', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(routes());
      await openCreateForm(user);

      // Act
      await user.click(screen.getByRole('combobox', { name: 'DNS namespace' }));

      // Assert
      expect(await screen.findByRole('option', { name: /shop\.local/ })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /shop-api/ })).not.toBeInTheDocument();
    });

    it('should ask for a container port when the existing service has SRV records', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes());
      await openCreateForm(user);

      // Act
      await user.click(
        screen.getByRole('radio', { name: 'Select existing service discovery service' }),
      );
      expect(
        screen.queryByRole('button', { name: /^Container port to register/ }),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /^Existing service discovery service/ }));
      await user.click(await screen.findByRole('option', { name: /web\.shop\.local/ }));
      expect(screen.getByRole('button', { name: /^Container port to register/ })).toHaveTextContent(
        'web:80',
      );
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: SERVICE })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toEqual([
        expect.objectContaining({
          serviceDiscovery: {
            service: { type: 'existing', id: 'srv-1' },
            container: { name: 'web', port: 80 },
          },
        }),
      ]);
    });
  });

  describe('Update service', () => {
    async function openUpdateForm(): Promise<void> {
      renderApp(ecsPaths.updateService(CLUSTER, SERVICE));
      await screen.findByRole('checkbox', { name: 'Use service discovery' });
    }

    it('should send nothing when its Cloud Map service is gone and was not touched', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        routes(SETTINGS, {
          '/api/ecs/discovery-services': { body: { discoveryServices: [] } },
        }),
      );
      await openUpdateForm();
      expect(screen.getByRole('checkbox', { name: 'Use service discovery' })).toBeChecked();

      // Act
      await user.click(screen.getByRole('button', { name: 'Update' }));

      // Assert
      expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)[0]).not.toHaveProperty(
        'serviceDiscovery',
      );
    });

    it('should show at the service discovery name that it is taken', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(routes(null, { [`PATCH ${SERVICE_API_PATH}`]: NAME_TAKEN }));
      await openUpdateForm();
      await user.click(screen.getByRole('checkbox', { name: 'Use service discovery' }));
      await user.type(screen.getByRole('combobox', { name: 'DNS namespace' }), 'shop.local');

      // Act
      await user.click(screen.getByRole('button', { name: 'Update' }));

      // Assert
      await expectTakenNameAtField(user);
    });

    it('should send null when service discovery is turned off', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes(SETTINGS));
      await openUpdateForm();

      // Act
      await user.click(screen.getByRole('checkbox', { name: 'Use service discovery' }));
      await user.click(screen.getByRole('button', { name: 'Update' }));

      // Assert
      expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)).toEqual([
        expect.objectContaining({ serviceDiscovery: null }),
      ]);
    });
  });

  describe('Configuration and networking tab', () => {
    const TAB_PATH = ecsPaths.service(CLUSTER, SERVICE, 'configuration');

    it('should link each registered task to its own cluster', async () => {
      // Arrange: a service of another cluster registers in the same Cloud Map service
      mockApi(
        routes(SETTINGS, {
          '/api/ecs/discovery-services/srv-1': {
            body: {
              discoveryService: {
                ...DISCOVERY_SERVICE,
                instances: [
                  {
                    id: 'task-9',
                    clusterName: 'prod',
                    serviceName: 'other',
                    ipv4Address: '172.31.0.9',
                    port: 80,
                    healthStatus: 'HEALTHY',
                  },
                ],
              },
            },
          },
        }),
      );

      // Act
      renderApp(TAB_PATH);

      // Assert
      expect(await screen.findByText('web.shop.local')).toBeInTheDocument();
      const row = screen.getByRole('row', { name: /task-9/ });
      expect(within(row).getByText('172.31.0.9')).toBeInTheDocument();
      expect(within(row).getByRole('link', { name: 'task-9' })).toHaveAttribute(
        'href',
        ecsPaths.task('prod', 'task-9'),
      );
    });

    it('should say when the Cloud Map service is gone', async () => {
      mockApi(
        routes(SETTINGS, {
          '/api/ecs/discovery-services/srv-1': {
            status: 404,
            body: { error: { code: 'ServiceNotFound', message: 'It does not exist.' } },
          },
        }),
      );

      renderApp(TAB_PATH);

      expect(
        await screen.findByText(/srv-1 no longer exists in AWS Cloud Map/),
      ).toBeInTheDocument();
    });

    it('should say when the service does not use it', async () => {
      mockApi(routes());

      renderApp(TAB_PATH);

      expect(
        await screen.findByText('The service does not use service discovery.'),
      ).toBeInTheDocument();
    });
  });
});
