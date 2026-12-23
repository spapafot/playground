import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  clusterApiUrl,
  clusterDetail,
  clusterSummary,
  DEFAULT_SECURITY_GROUP_ID,
  serviceDetail,
  SUBNET_IDS,
  VPC_ID,
  workloadPickerRoutes,
} from '../clusters/clusters-test-data';
import { ecsPaths } from '../ecs-paths';

type User = ReturnType<typeof userEvent.setup>;

const CLUSTER = 'dev';
const SERVICE = 'web-svc';
const CREATE_API_PATH = clusterApiUrl(CLUSTER, '/services');

function baseRoutes(extra: Parameters<typeof mockApi>[0] = {}): Parameters<typeof mockApi>[0] {
  return {
    ...workloadPickerRoutes(),
    // The pickers ask for every subnet and group until the default VPC is chosen
    '/api/ec2/network/subnets': { body: { subnets: [] } },
    '/api/ec2/network/security-groups': { body: { securityGroups: [] } },
    '/api/ecs/clusters': { body: { clusters: [clusterSummary(CLUSTER), clusterSummary('prod')] } },
    [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } },
    ...extra,
  };
}

function createPath(taskDefinition?: string): string {
  const path = ecsPaths.createService(CLUSTER);
  return taskDefinition ? `${path}?taskDefinition=${encodeURIComponent(taskDefinition)}` : path;
}

/** Waits until the default VPC's subnets are chosen, the last thing the form fills in. */
async function waitForNetworking(): Promise<void> {
  expect(await screen.findByRole('button', { name: /^VPC/ })).toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /^VPC/ })).toHaveTextContent(`${VPC_ID} (default)`),
  );
  for (const subnetId of SUBNET_IDS) {
    expect(await screen.findByText(subnetId)).toBeInTheDocument();
  }
}

async function typeServiceName(user: User, name: string): Promise<void> {
  await user.type(await screen.findByRole('textbox', { name: 'Service name' }), name);
}

describe('CreateServicePage', () => {
  it('should say when the cluster does not exist', async () => {
    // Arrange
    mockApi({
      [clusterApiUrl('gone')]: { status: 404, body: errorBody('NOT_FOUND', 'Cluster not found.') },
    });

    // Act
    renderApp(ecsPaths.createService('gone'));

    // Assert
    expect(await screen.findByText('Cluster not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create' })).toBeNull();
  });

  it('should prefill the family and revision of ?taskDefinition=family:revision', async () => {
    // Arrange
    mockApi(baseRoutes());

    // Act
    renderApp(createPath('web:1'));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Create service' })).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Task definition family/ })).toHaveTextContent(
        'web',
      ),
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Task definition revision/ })).toHaveTextContent(
        '1',
      ),
    );
    expect(screen.getByRole('button', { name: /^Existing cluster/ })).toHaveTextContent(CLUSTER);
  });

  it('should choose the latest active revision for ?taskDefinition=family', async () => {
    // Arrange
    mockApi(baseRoutes());

    // Act
    renderApp(createPath('web'));

    // Assert
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Task definition revision/ })).toHaveTextContent(
        '2 (LATEST)',
      ),
    );
  });

  it('should choose the default VPC, all its subnets and its default security group', async () => {
    // Arrange
    mockApi(baseRoutes());

    // Act
    renderApp(createPath('web:2'));

    // Assert
    await waitForNetworking();
    expect(screen.getByText('default')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Turned on/ })).toBeChecked();
  });

  it('should refuse a missing service name and a family without revision', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(baseRoutes());
    renderApp(createPath());
    await screen.findByRole('textbox', { name: 'Service name' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Enter a service name.')).toBeInTheDocument();
    expect(screen.getByText('Choose a task definition family and revision.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toHaveLength(0);
  });

  it('should refuse a name with characters ECS does not allow', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(baseRoutes());
    renderApp(createPath('web:2'));
    await typeServiceName(user, 'web svc');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findAllByText(
        'Up to 255 letters (uppercase and lowercase), numbers, hyphens, and underscores are allowed.',
      ),
    ).not.toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toHaveLength(0);
  });

  it('should refuse a max running tasks percent below the min', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(baseRoutes());
    renderApp(createPath('web:2'));
    await typeServiceName(user, SERVICE);
    await user.click(screen.getByRole('button', { name: 'Deployment options' }));
    const maximum = screen.getByRole('spinbutton', { name: 'Max running tasks %' });
    await user.clear(maximum);
    await user.type(maximum, '50');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('Max running tasks must be at least Min running tasks.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toHaveLength(0);
  });

  it('should create the service with the cluster default strategy and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const created = serviceDetail(CLUSTER, SERVICE);
    const fetchMock = mockApi(
      baseRoutes({
        [`POST ${CREATE_API_PATH}`]: { status: 201, body: { service: created } },
        [clusterApiUrl(CLUSTER, `/services/${SERVICE}`)]: { body: { service: created } },
        [clusterApiUrl(CLUSTER, `/tasks?desiredStatus=RUNNING&serviceName=${SERVICE}`)]: {
          body: { tasks: [] },
        },
      }),
    );
    renderApp(createPath('web:2'));
    await waitForNetworking();
    await typeServiceName(user, SERVICE);
    const desiredTasks = screen.getByRole('spinbutton', { name: 'Desired tasks' });
    await user.clear(desiredTasks);
    await user.type(desiredTasks, '2');
    await user.click(screen.getByRole('button', { name: 'Tags - optional' }));
    await user.click(screen.getByRole('button', { name: 'Add tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'web');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText(`Service ${SERVICE} has been created successfully.`),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: SERVICE })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toEqual([
      {
        capacityProviderStrategy: [{ capacityProvider: 'FARGATE', base: 0, weight: 1 }],
        platformVersion: 'LATEST',
        taskDefinition: 'web:2',
        network: {
          subnets: SUBNET_IDS,
          securityGroups: [DEFAULT_SECURITY_GROUP_ID],
          assignPublicIp: true,
        },
        serviceName: SERVICE,
        desiredCount: 2,
        deployment: {
          minimumHealthyPercent: 100,
          maximumPercent: 200,
          circuitBreaker: { enable: true, rollback: true },
        },
        tags: { team: 'web' },
      },
    ]);
  });

  it('should send the Fargate launch type when it is chosen instead of a strategy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      baseRoutes({
        [`POST ${CREATE_API_PATH}`]: { status: 409, body: errorBody('CONFLICT', 'Stop here.') },
      }),
    );
    renderApp(createPath('web:2'));
    await waitForNetworking();
    await typeServiceName(user, SERVICE);
    await user.click(screen.getByRole('radio', { name: /^Launch type/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toHaveLength(1),
    );
    const [body] = getRequestBodies(fetchMock, 'POST', CREATE_API_PATH);
    expect(body).toMatchObject({ launchType: 'FARGATE', platformVersion: 'LATEST' });
    expect(body).not.toHaveProperty('capacityProviderStrategy');
  });

  it('should leave out networking for a task definition that does not use awsvpc', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      baseRoutes({
        '/api/ecs/task-definitions/web/2': {
          body: { taskDefinition: { family: 'web', revision: 2, networkMode: 'bridge' } },
        },
        [`POST ${CREATE_API_PATH}`]: { status: 409, body: errorBody('CONFLICT', 'Stop here.') },
      }),
    );
    renderApp(createPath('web:2'));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Networking' })).toBeNull());
    await typeServiceName(user, SERVICE);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toHaveLength(1),
    );
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)[0]).not.toHaveProperty('network');
  });

  it('should show at the service name that it is taken', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      baseRoutes({
        [`POST ${CREATE_API_PATH}`]: {
          status: 409,
          body: errorBody('ServiceAlreadyExistsException', 'The cluster already has it.'),
        },
      }),
    );
    renderApp(createPath('web:2'));
    await waitForNetworking();
    await typeServiceName(user, SERVICE);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    const nameInput = screen.getByRole('textbox', { name: 'Service name' });
    await waitFor(() =>
      expect(nameInput).toHaveAccessibleDescription(/A service with this name already exists/),
    );
    await waitFor(() => expect(nameInput).toHaveFocus());
    expect(screen.queryByText('Failed to create service')).not.toBeInTheDocument();
    await user.type(nameInput, '-2');
    expect(nameInput).not.toHaveAccessibleDescription(/already exists/);
  });

  it.each([
    ['InvalidParameterException', 'The service is still draining.'],
    // What the API makes of "this emulator holds at most 64 services; delete one before creating another"
    [
      'LimitExceededException',
      'The emulator holds at most 64 services, and deleted ones count too. Only a new emulator, which starts empty, clears them.',
    ],
  ])('should show an API error (%s) in a flash and stay on the form', async (code, message) => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      baseRoutes({
        [`POST ${CREATE_API_PATH}`]: { status: 400, body: errorBody(code, message) },
      }),
    );
    renderApp(createPath('web:2'));
    await waitForNetworking();
    await typeServiceName(user, SERVICE);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Failed to create service')).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Create service' })).toBeVisible();
  });
});
