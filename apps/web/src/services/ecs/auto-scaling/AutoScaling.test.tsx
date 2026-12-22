import { screen } from '@testing-library/react';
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
  workloadPickerRoutes,
} from '../clusters/clusters-test-data';
import { ecsPaths } from '../ecs-paths';

type Routes = Parameters<typeof mockApi>[0];

const CLUSTER = 'dev';
const SERVICE = 'web-svc';
const CREATE_API_PATH = clusterApiUrl(CLUSTER, '/services');
const SERVICE_API_PATH = clusterApiUrl(CLUSTER, `/services/${SERVICE}`);
const AUTO_SCALING_API_PATH = `${SERVICE_API_PATH}/auto-scaling`;
const HIGH_ALARM = 'TargetTracking-service/dev/web-svc-AlarmHigh-1';
const CPU_METRIC = 'ECSServiceAverageCPUUtilization';
const AUTO_SCALING = {
  minCapacity: 1,
  maxCapacity: 4,
  policies: [
    {
      policyName: 'cpu',
      policyType: 'TargetTrackingScaling',
      metric: CPU_METRIC,
      targetValue: 50,
      scaleOutCooldown: 60,
      scaleInCooldown: 120,
      disableScaleIn: false,
      alarmNames: [HIGH_ALARM],
    },
    {
      policyName: 'step',
      policyType: 'StepScaling',
      metric: null,
      targetValue: null,
      scaleOutCooldown: null,
      scaleInCooldown: null,
      disableScaleIn: false,
      alarmNames: [],
    },
  ],
  activities: [
    {
      activityId: 'activity-1',
      description: 'Setting desired count to 2.',
      cause: 'monitor alarm in state ALARM triggered policy cpu',
      statusCode: 'Successful',
      statusMessage: 'Successfully set desired count to 2.',
      startTime: '2026-12-01T10:00:00.000Z',
      endTime: '2026-12-01T10:00:03.000Z',
    },
  ],
};

function routes(extra: Routes = {}): Routes {
  const service = serviceDetail(CLUSTER, SERVICE);
  return {
    ...workloadPickerRoutes(),
    '/api/ec2/network/subnets': { body: { subnets: [] } },
    '/api/ec2/network/security-groups': { body: { securityGroups: [] } },
    '/api/ecs/clusters': { body: { clusters: [clusterSummary(CLUSTER)] } },
    [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } },
    [SERVICE_API_PATH]: { body: { service } },
    [AUTO_SCALING_API_PATH]: { body: { autoScaling: AUTO_SCALING } },
    [`PATCH ${SERVICE_API_PATH}`]: { body: { service } },
    [`PUT ${AUTO_SCALING_API_PATH}`]: { body: { autoScaling: AUTO_SCALING } },
    [`DELETE ${AUTO_SCALING_API_PATH}`]: { status: 204 },
    [`POST ${CREATE_API_PATH}`]: { status: 201, body: { service } },
    ...extra,
  };
}

async function openUpdateForm(): Promise<void> {
  renderApp(ecsPaths.updateService(CLUSTER, SERVICE));
  await screen.findByRole('heading', { level: 1, name: `Update ${SERVICE}` });
}

describe('ECS service auto scaling', () => {
  it('should create a service with limits and a scaling policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    renderApp(`${ecsPaths.createService(CLUSTER)}?taskDefinition=web:2`);
    await user.type(await screen.findByRole('textbox', { name: 'Service name' }), SERVICE);
    for (const subnetId of SUBNET_IDS) await screen.findByText(subnetId);

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Use service auto scaling' }));
    await user.click(screen.getByRole('button', { name: 'Add scaling policy' }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Enter a policy name.')).toBeInTheDocument();

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Policy name' }), 'cpu');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText(/has been created successfully/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)[0]).toMatchObject({
      autoScaling: {
        minCapacity: 1,
        maxCapacity: 10,
        policies: [{ policyName: 'cpu', metric: CPU_METRIC, targetValue: 70 }],
      },
    });
  });

  it('should send only the changed limits and keep the step policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    await openUpdateForm();
    const maximum = screen.getByRole('spinbutton', { name: 'Maximum number of tasks' });
    expect(screen.getByText('These policies stay as they are: step.')).toBeInTheDocument();

    // Act
    await user.clear(maximum);
    await user.type(maximum, '6');
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', AUTO_SCALING_API_PATH)).toEqual([
      {
        minCapacity: 1,
        maxCapacity: 6,
        policies: [
          {
            policyName: 'cpu',
            metric: CPU_METRIC,
            targetValue: 50,
            scaleOutCooldown: 60,
            scaleInCooldown: 120,
            disableScaleIn: false,
          },
        ],
      },
    ]);
  });

  it('should leave auto scaling alone when the form does not change it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    await openUpdateForm();

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', AUTO_SCALING_API_PATH)).toHaveLength(0);
  });

  it('should turn auto scaling off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes());
    await openUpdateForm();

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Use service auto scaling' }));
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', AUTO_SCALING_API_PATH)).toHaveLength(1);
  });

  it('should say that only auto scaling failed and stay on the form', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      routes({
        [`DELETE ${AUTO_SCALING_API_PATH}`]: {
          status: 400,
          body: errorBody('ValidationException', 'Not now.'),
        },
      }),
    );
    await openUpdateForm();

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Use service auto scaling' }));
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(
      await screen.findByText('The service was updated, but its auto scaling was not'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: `Update ${SERVICE}` })).toBeVisible();
  });

  it('should show the limits, policies and activities of the service', async () => {
    // Arrange
    mockApi(routes());

    // Act
    renderApp(ecsPaths.service(CLUSTER, SERVICE, 'autoscaling'));

    // Assert
    expect(await screen.findByText('Average CPU utilization')).toBeInTheDocument();
    expect(screen.getByText('Step scaling')).toBeInTheDocument();
    expect(screen.getByText('Setting desired count to 2.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: HIGH_ALARM })).toHaveAttribute(
      'href',
      `/cloudwatch/alarms/${encodeURIComponent(HIGH_ALARM)}`,
    );
  });

  it('should offer to turn auto scaling on', async () => {
    // Arrange
    mockApi(routes({ [AUTO_SCALING_API_PATH]: NO_AUTO_SCALING_ROUTE }));

    // Act
    renderApp(ecsPaths.service(CLUSTER, SERVICE, 'autoscaling'));

    // Assert
    expect(await screen.findByText('Service auto scaling is turned off')).toBeInTheDocument();
  });
});
