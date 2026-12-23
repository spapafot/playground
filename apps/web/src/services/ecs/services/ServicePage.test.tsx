import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import {
  clusterApiUrl,
  clusterDetail,
  DEFAULT_SECURITY_GROUP_ID,
  serviceDetail,
  serviceSummary,
  SUBNET_IDS,
  taskSummary,
  NO_AUTO_SCALING_ROUTE,
  VPC_ID,
  workloadPickerRoutes,
} from '../clusters/clusters-test-data';
import type { ServiceDetail } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';
// The routes load both pages on demand. Under load that can take longer than a query waits, so
// they are loaded before the tests.
import '../clusters/ClusterPage';
import './ServicePage';

const CLUSTER = 'dev';
const SERVICE = 'web-svc';
const SERVICE_API_PATH = clusterApiUrl(CLUSTER, `/services/${SERVICE}`);
const SERVICE_TASKS_API_PATH = clusterApiUrl(
  CLUSTER,
  `/tasks?desiredStatus=RUNNING&serviceName=${SERVICE}`,
);
const TASK_ID = '0a1b2c3d4e5f60718293a4b5c6d7e8f9';

function serviceRoutes(
  service: ServiceDetail = serviceDetail(CLUSTER, SERVICE),
  extra: Parameters<typeof mockApi>[0] = {},
): Parameters<typeof mockApi>[0] {
  return {
    [SERVICE_API_PATH]: { body: { service } },
    [SERVICE_TASKS_API_PATH]: {
      body: { tasks: [taskSummary(CLUSTER, TASK_ID, { startedBy: 'ecs-svc/1111' })] },
    },
    // The Configuration and networking tab finds the VPC of the service's subnets
    '/api/ec2/network/subnets': {
      body: {
        subnets: [
          {
            subnetId: SUBNET_IDS[0],
            name: null,
            vpcId: VPC_ID,
            availabilityZone: 'us-east-1a',
            availabilityZoneId: null,
            cidrBlock: '172.31.0.0/20',
            availableIpAddressCount: 4091,
            defaultForAz: true,
            mapPublicIpOnLaunch: true,
            state: 'available',
          },
        ],
      },
    },
    ...extra,
  };
}

function servicePath(tab?: string): string {
  const path = ecsPaths.service(CLUSTER, SERVICE);
  return tab ? `${path}?tab=${tab}` : path;
}

describe('ServicePage', () => {
  it('should show the service overview and its tasks', async () => {
    // Arrange
    mockApi(serviceRoutes());

    // Act
    renderApp(servicePath());

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: SERVICE })).toBeVisible();
    expect(await screen.findByText('0 Pending | 1 Running')).toBeInTheDocument();
    expect(screen.getByText('Desired tasks: 1')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('REPLICA')).toBeInTheDocument();
    // The breadcrumbs link the cluster too
    expect(
      screen.getAllByRole('link', { name: CLUSTER }).map((link) => link.getAttribute('href')),
    ).toContain(ecsPaths.cluster(CLUSTER));
    expect(screen.getAllByRole('link', { name: 'web:2' })[0]).toHaveAttribute(
      'href',
      ecsPaths.revision('web', 2),
    );
    expect(await screen.findByRole('link', { name: TASK_ID })).toHaveAttribute(
      'href',
      ecsPaths.task(CLUSTER, TASK_ID),
    );
    // A service's tasks come without "Run new task"
    expect(screen.queryByRole('button', { name: 'Run new task' })).toBeNull();
  });

  it("should show the logs of the service's tasks", async () => {
    // Arrange
    mockApi(
      serviceRoutes(undefined, {
        '/api/ecs/task-definitions/web/2': workloadPickerRoutes()[
          '/api/ecs/task-definitions/web/2'
        ] ?? { status: 404 },
        [`${SERVICE_API_PATH}/logs?limit=100`]: {
          body: {
            events: [
              {
                id: '1',
                timestamp: '2026-11-20T09:15:00.123Z',
                message: 'hello from web',
                containerName: 'web',
                taskId: TASK_ID,
                logGroupName: '/ecs/web',
                logStreamName: `ecs/web/${TASK_ID}`,
              },
            ],
            nextToken: null,
          },
        },
      }),
    );

    // Act
    renderApp(servicePath('logs'));

    // Assert
    expect(await screen.findByText('hello from web')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: TASK_ID })).toHaveAttribute(
      'href',
      ecsPaths.task(CLUSTER, TASK_ID),
    );
    expect(screen.getByRole('link', { name: 'View in CloudWatch' })).toHaveAttribute(
      'href',
      cloudwatchPaths.logGroup('/ecs/web'),
    );
  });

  it('should list the deployments, newest first, with why a rollout failed', async () => {
    // Arrange
    const user = userEvent.setup();
    const service = serviceDetail(CLUSTER, SERVICE, {
      deployments: [
        {
          id: 'ecs-svc/2222',
          status: 'PRIMARY',
          rolloutState: 'FAILED',
          rolloutStateReason: 'ECS deployment circuit breaker: tasks failed to start.',
          taskDefinition: 'web:3',
          desiredCount: 1,
          pendingCount: 1,
          runningCount: 0,
          failedTasks: 0,
          createdAt: null,
          updatedAt: null,
        },
        ...serviceDetail(CLUSTER, SERVICE).deployments.map((deployment) => ({
          ...deployment,
          status: 'ACTIVE',
        })),
      ],
    });
    mockApi(serviceRoutes(service));
    renderApp(servicePath());

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Deployments' }));

    // Assert
    const rows = within(await screen.findByRole('table', { name: /Deployments/ })).getAllByRole(
      'row',
    );
    expect(rows[1]).toHaveTextContent('ecs-svc/2222');
    expect(rows[1]).toHaveTextContent('Failed');
    expect(rows[1]).toHaveTextContent('ECS deployment circuit breaker: tasks failed to start.');
    expect(rows[2]).toHaveTextContent('ecs-svc/1111');
    expect(rows[2]).toHaveTextContent('Completed');
  });

  it('should filter the events by message', async () => {
    // Arrange
    const user = userEvent.setup();
    const service = serviceDetail(CLUSTER, SERVICE, {
      events: [
        { id: 'event-2', createdAt: null, message: `(service ${SERVICE}) has started 1 tasks.` },
        { id: 'event-1', createdAt: null, message: `(service ${SERVICE}) reached a steady state.` },
      ],
    });
    mockApi(serviceRoutes(service));
    renderApp(servicePath('events'));
    await screen.findByText(`(service ${SERVICE}) has started 1 tasks.`);

    // Act
    await user.type(screen.getByRole('searchbox', { name: 'Filter events' }), 'steady');

    // Assert
    await waitFor(() =>
      expect(screen.queryByText(`(service ${SERVICE}) has started 1 tasks.`)).toBeNull(),
    );
    expect(screen.getByText(`(service ${SERVICE}) reached a steady state.`)).toBeInTheDocument();
    expect(screen.getAllByText('1 matches')).not.toHaveLength(0);
  });

  it('should show the deployment settings and the network configuration', async () => {
    // Arrange
    mockApi(serviceRoutes());

    // Act
    renderApp(servicePath('configuration'));

    // Assert
    expect(await screen.findByText('Service configuration')).toBeInTheDocument();
    expect(screen.getByText('Turned on, with rollback')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('200%')).toBeInTheDocument();
    expect(screen.getByText('Rolling')).toBeInTheDocument();
    expect(screen.getByText(SUBNET_IDS[0] ?? '')).toBeInTheDocument();
    expect(screen.getByText(DEFAULT_SECURITY_GROUP_ID)).toBeInTheDocument();
    expect(await screen.findByText(VPC_ID)).toBeInTheDocument();
  });

  it('should save the tags in Manage tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      serviceRoutes(serviceDetail(CLUSTER, SERVICE, { tags: { team: 'web' } }), {
        [`PUT ${SERVICE_API_PATH}/tags`]: { status: 204 },
      }),
    );
    renderApp(servicePath('tags'));
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = screen.getByRole('dialog', { name: 'Manage tags' });
    await user.click(within(dialog).getByRole('button', { name: 'Add tag' }));
    const keys = within(dialog).getAllByPlaceholderText('Enter key');
    const values = within(dialog).getAllByPlaceholderText('Enter value');
    await user.type(keys[1] as HTMLElement, 'stage');
    await user.type(values[1] as HTMLElement, 'dev');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`Tags of ${SERVICE} have been updated.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${SERVICE_API_PATH}/tags`)).toEqual([
      { tags: { team: 'web', stage: 'dev' } },
    ]);
  });

  it('should force delete the service and return to the cluster services', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      serviceRoutes(undefined, {
        [`DELETE ${SERVICE_API_PATH}?force=true`]: { status: 204 },
        [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } },
        [clusterApiUrl(CLUSTER, '/services')]: {
          body: { services: [serviceSummary(CLUSTER, SERVICE, { status: 'DRAINING' })] },
        },
      }),
    );
    renderApp(servicePath());
    await user.click(await screen.findByRole('button', { name: 'Delete service' }));
    const dialog = screen.getByRole('dialog', { name: `Delete ${SERVICE}?` });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Force delete' }));
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Service ${SERVICE} has been deleted.`)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: CLUSTER })).toBeVisible();
    expect(await screen.findByRole('tab', { name: 'Services' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      fetchMock.mock.calls.filter(
        ([input, init]) =>
          String(input) === `${SERVICE_API_PATH}?force=true` &&
          (init as RequestInit | undefined)?.method === 'DELETE',
      ),
    ).toHaveLength(1);
  });

  it('should show the emulator message when the delete fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      serviceRoutes(undefined, {
        [`DELETE ${SERVICE_API_PATH}?force=false`]: {
          status: 409,
          body: errorBody('CONFLICT', 'The service cannot be stopped while it is scaled above 0.'),
        },
      }),
    );
    renderApp(servicePath());
    await user.click(await screen.findByRole('button', { name: 'Delete service' }));
    const dialog = screen.getByRole('dialog', { name: `Delete ${SERVICE}?` });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await within(dialog).findByText('Failed to delete service')).toBeInTheDocument();
    expect(
      within(dialog).getByText('The service cannot be stopped while it is scaled above 0.'),
    ).toBeInTheDocument();
  });

  it('should open Update service from the header', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      serviceRoutes(undefined, {
        '/api/ecs/task-definitions/web': { body: { revisions: [] } },
        [`${SERVICE_API_PATH}/auto-scaling`]: NO_AUTO_SCALING_ROUTE,
      }),
    );
    renderApp(servicePath());

    // Act
    await user.click(await screen.findByRole('button', { name: 'Update service' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: `Update ${SERVICE}` }),
    ).toBeVisible();
  });

  it('should say when the service does not exist', async () => {
    // Arrange
    mockApi({
      [SERVICE_API_PATH]: {
        status: 404,
        body: errorBody('NOT_FOUND', `The service ${SERVICE} does not exist in the cluster.`),
      },
    });

    // Act
    renderApp(servicePath());

    // Assert
    expect(await screen.findByText('Service not found')).toBeInTheDocument();
    expect(
      screen.getByText(`The service ${SERVICE} does not exist in the cluster ${CLUSTER}.`, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View services' })).toHaveAttribute(
      'href',
      ecsPaths.cluster(CLUSTER, 'services'),
    );
  });
});
