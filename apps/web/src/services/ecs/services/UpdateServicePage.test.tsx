import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  clusterApiUrl,
  NO_AUTO_SCALING_ROUTE,
  serviceDetail,
  workloadPickerRoutes,
} from '../clusters/clusters-test-data';
import { ecsPaths } from '../ecs-paths';

type User = ReturnType<typeof userEvent.setup>;

const CLUSTER = 'dev';
const SERVICE = 'web-svc';
const SERVICE_API_PATH = clusterApiUrl(CLUSTER, `/services/${SERVICE}`);
const UPDATE_PATH = ecsPaths.updateService(CLUSTER, SERVICE);
const DEPLOYMENT = {
  minimumHealthyPercent: 50,
  maximumPercent: 150,
  circuitBreaker: { enable: false, rollback: false },
};

function updateRoutes(extra: Parameters<typeof mockApi>[0] = {}): Parameters<typeof mockApi>[0] {
  const service = serviceDetail(CLUSTER, SERVICE, {
    desiredCount: 2,
    runningCount: 2,
    deploymentConfiguration: { ...DEPLOYMENT, strategy: 'ROLLING' },
  });
  return {
    ...workloadPickerRoutes(),
    [SERVICE_API_PATH]: { body: { service } },
    [`${SERVICE_API_PATH}/auto-scaling`]: NO_AUTO_SCALING_ROUTE,
    [`PATCH ${SERVICE_API_PATH}`]: { body: { service } },
    [clusterApiUrl(CLUSTER, `/tasks?desiredStatus=RUNNING&serviceName=${SERVICE}`)]: {
      body: { tasks: [] },
    },
    ...extra,
  };
}

async function setDesiredTasks(user: User, value: string): Promise<void> {
  const input = await screen.findByRole('spinbutton', { name: 'Desired tasks' });
  await user.clear(input);
  await user.type(input, value);
}

describe('UpdateServicePage', () => {
  it('should prefill the revision, the desired tasks and the deployment settings', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(updateRoutes());

    // Act
    renderApp(UPDATE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Deployment options' }));
    await user.click(screen.getByRole('button', { name: 'Deployment failure detection' }));

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: `Update ${SERVICE}` })).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Task definition revision/ })).toHaveTextContent(
        '2 (LATEST)',
      ),
    );
    expect(screen.getByRole('spinbutton', { name: 'Desired tasks' })).toHaveValue(2);
    expect(screen.getByRole('spinbutton', { name: 'Min running tasks %' })).toHaveValue(50);
    expect(screen.getByRole('spinbutton', { name: 'Max running tasks %' })).toHaveValue(150);
    expect(
      screen.getByRole('checkbox', { name: /Use the Amazon ECS deployment circuit breaker/ }),
    ).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /^Force new deployment/ })).not.toBeChecked();
  });

  it('should send the desired tasks without a task definition when the revision is kept', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(updateRoutes());
    renderApp(UPDATE_PATH);
    await setDesiredTasks(user, '3');

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: SERVICE })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)).toEqual([
      { desiredCount: 3, deployment: DEPLOYMENT },
    ]);
  });

  it('should send the new revision and a forced deployment', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(updateRoutes());
    renderApp(UPDATE_PATH);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Task definition revision/ })).toHaveTextContent(
        '2 (LATEST)',
      ),
    );
    await user.click(screen.getByRole('button', { name: /^Task definition revision/ }));
    await user.click(within(screen.getByRole('listbox')).getByText('1'));
    await user.click(screen.getByRole('checkbox', { name: /^Force new deployment/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)).toEqual([
        {
          desiredCount: 2,
          taskDefinition: 'web:1',
          forceNewDeployment: true,
          deployment: DEPLOYMENT,
        },
      ]),
    );
  });

  it('should refuse desired tasks that are not a whole number', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(updateRoutes());
    renderApp(UPDATE_PATH);
    await setDesiredTasks(user, '1.5');

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Enter a whole number.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)).toHaveLength(0);
  });

  it('should show the API error in a flash', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      updateRoutes({
        [`PATCH ${SERVICE_API_PATH}`]: {
          status: 409,
          body: errorBody('CONFLICT', 'Service was not ACTIVE.'),
        },
      }),
    );
    renderApp(UPDATE_PATH);
    await screen.findByRole('spinbutton', { name: 'Desired tasks' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Failed to update service')).toBeInTheDocument();
    expect(screen.getByText('Service was not ACTIVE.')).toBeInTheDocument();
  });

  it('should say when the service does not exist', async () => {
    // Arrange
    mockApi({
      [SERVICE_API_PATH]: { status: 404, body: errorBody('NOT_FOUND', 'Service not found.') },
    });

    // Act
    renderApp(UPDATE_PATH);

    // Assert
    expect(await screen.findByText('Service not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View services' })).toHaveAttribute(
      'href',
      ecsPaths.cluster(CLUSTER, 'services'),
    );
  });
});
