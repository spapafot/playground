import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  clusterApiUrl,
  clusterDetail,
  clusterSummary,
  DEFAULT_SECURITY_GROUP_ID,
  SUBNET_IDS,
  taskSummary,
  VPC_ID,
  workloadPickerRoutes,
} from '../clusters/clusters-test-data';
import type { RunTaskResult } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';
// The routes load both pages on demand. Under load that can take longer than a query waits, so
// they are loaded before the tests.
import '../clusters/ClusterPage';
import './RunTaskPage';

type User = ReturnType<typeof userEvent.setup>;

const CLUSTER = 'dev';
const RUN_API_PATH = clusterApiUrl(CLUSTER, '/tasks');
const NETWORK = {
  subnets: SUBNET_IDS,
  securityGroups: [DEFAULT_SECURITY_GROUP_ID],
  assignPublicIp: true,
};

function runRoutes(extra: Parameters<typeof mockApi>[0] = {}): Parameters<typeof mockApi>[0] {
  return {
    ...workloadPickerRoutes(),
    // The pickers ask for every subnet and group until the default VPC is chosen
    '/api/ec2/network/subnets': { body: { subnets: [] } },
    '/api/ec2/network/security-groups': { body: { securityGroups: [] } },
    '/api/ecs/clusters': { body: { clusters: [clusterSummary(CLUSTER)] } },
    [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } },
    [clusterApiUrl(CLUSTER, '/tasks?desiredStatus=RUNNING')]: { body: { tasks: [] } },
    ...extra,
  };
}

function runResult(result: RunTaskResult): { status: number; body: RunTaskResult } {
  return { status: 201, body: result };
}

function runPath(): string {
  return `${ecsPaths.runTask(CLUSTER)}?taskDefinition=web:2`;
}

/** Waits until the default VPC's subnets are chosen, the last thing the form fills in. */
async function waitForNetworking(): Promise<void> {
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /^VPC/ })).toHaveTextContent(`${VPC_ID} (default)`),
  );
  for (const subnetId of SUBNET_IDS) {
    expect(await screen.findByText(subnetId)).toBeInTheDocument();
  }
}

async function setTaskCount(user: User, value: string): Promise<void> {
  const input = screen.getByRole('spinbutton', { name: 'Desired tasks' });
  await user.clear(input);
  await user.type(input, value);
}

describe('RunTaskPage', () => {
  it('should run one task without a group or overrides and open the cluster tasks', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      runRoutes({
        [`POST ${RUN_API_PATH}`]: runResult({
          tasks: [taskSummary(CLUSTER, 'task-1')],
          failures: [],
        }),
      }),
    );
    renderApp(runPath());
    await waitForNetworking();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Created 1 task.')).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Tasks' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(getRequestBodies(fetchMock, 'POST', RUN_API_PATH)).toEqual([
      {
        capacityProviderStrategy: [{ capacityProvider: 'FARGATE', base: 0, weight: 1 }],
        platformVersion: 'LATEST',
        taskDefinition: 'web:2',
        network: NETWORK,
        count: 1,
        tags: {},
      },
    ]);
  });

  it('should send the count, the group and the container overrides', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      runRoutes({
        [`POST ${RUN_API_PATH}`]: runResult({
          tasks: [taskSummary(CLUSTER, 'task-1'), taskSummary(CLUSTER, 'task-2')],
          failures: [],
        }),
      }),
    );
    renderApp(runPath());
    await waitForNetworking();
    await setTaskCount(user, '2');
    await user.type(screen.getByRole('textbox', { name: 'Task group' }), 'batch');
    await user.click(screen.getByRole('button', { name: 'Task overrides - optional' }));
    await user.type(
      await screen.findByRole('textbox', { name: 'Command override for web' }),
      'sh, -c, echo hello',
    );
    await user.click(screen.getByRole('button', { name: 'Add environment variable' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Environment variable 1 key for web' }),
      'MODE',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Environment variable 1 value for web' }),
      'test',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Created 2 tasks.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RUN_API_PATH)).toEqual([
      {
        capacityProviderStrategy: [{ capacityProvider: 'FARGATE', base: 0, weight: 1 }],
        platformVersion: 'LATEST',
        taskDefinition: 'web:2',
        network: NETWORK,
        count: 2,
        group: 'batch',
        containerOverrides: [
          {
            name: 'web',
            command: ['sh', '-c', 'echo hello'],
            environment: [{ name: 'MODE', value: 'test' }],
          },
        ],
        tags: {},
      },
    ]);
  });

  it('should choose the newest active revision when the link names an inactive one', async () => {
    // Arrange
    const user = userEvent.setup();
    const revisions = workloadPickerRoutes()['/api/ecs/task-definitions/web']?.body as {
      revisions: { revision: number; status: string }[];
    };
    const fetchMock = mockApi(
      runRoutes({
        '/api/ecs/task-definitions/web': {
          body: {
            revisions: revisions.revisions.map((revision) =>
              revision.revision === 1 ? { ...revision, status: 'INACTIVE' } : revision,
            ),
          },
        },
        [`POST ${RUN_API_PATH}`]: runResult({
          tasks: [taskSummary(CLUSTER, 'task-1')],
          failures: [],
        }),
      }),
    );
    renderApp(`${ecsPaths.runTask(CLUSTER)}?taskDefinition=web:1`);
    await waitForNetworking();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    await screen.findByText('Created 1 task.');
    expect(getRequestBodies(fetchMock, 'POST', RUN_API_PATH)).toEqual([
      expect.objectContaining({ taskDefinition: 'web:2' }),
    ]);
  });

  it('should say when the cluster does not exist', async () => {
    // Arrange
    mockApi({
      [clusterApiUrl('gone')]: { status: 404, body: errorBody('NOT_FOUND', 'Cluster not found.') },
    });

    // Act
    renderApp(ecsPaths.runTask('gone'));

    // Assert
    expect(await screen.findByText('Cluster not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create' })).toBeNull();
  });

  it('should refuse more than 10 tasks', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(runRoutes());
    renderApp(runPath());
    await waitForNetworking();
    await setTaskCount(user, '11');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Enter a number from 1 to 10.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RUN_API_PATH)).toHaveLength(0);
  });

  it('should refuse an environment variable override without a name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(runRoutes());
    renderApp(runPath());
    await waitForNetworking();
    await user.click(screen.getByRole('button', { name: 'Task overrides - optional' }));
    await user.click(await screen.findByRole('button', { name: 'Add environment variable' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Enter a variable name.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RUN_API_PATH)).toHaveLength(0);
  });

  it('should show each failure in an error flash and stay on the form', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      runRoutes({
        [`POST ${RUN_API_PATH}`]: runResult({
          tasks: [],
          failures: [{ arn: null, reason: 'RESOURCE:MEMORY', detail: 'Not enough memory.' }],
        }),
      }),
    );
    renderApp(runPath());
    await waitForNetworking();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Failed to run task')).toBeInTheDocument();
    expect(screen.getByText('RESOURCE:MEMORY: Not enough memory.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Run task' })).toBeVisible();
  });

  it('should show the API error in a flash', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      runRoutes({
        [`POST ${RUN_API_PATH}`]: {
          status: 400,
          body: errorBody('VALIDATION_ERROR', 'Network Configuration must be provided.'),
        },
      }),
    );
    renderApp(runPath());
    await waitForNetworking();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Failed to run task')).toBeInTheDocument();
    expect(screen.getByText('Network Configuration must be provided.')).toBeInTheDocument();
  });
});
