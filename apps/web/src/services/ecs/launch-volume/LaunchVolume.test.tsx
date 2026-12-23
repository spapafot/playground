import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  clusterApiUrl,
  clusterDetail,
  clusterSummary,
  NO_AUTO_SCALING_ROUTE,
  serviceDetail,
  taskSummary,
  VPC_ID,
  workloadPickerRoutes,
} from '../clusters/clusters-test-data';
import type { TaskDefinitionDetail } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';

type Routes = Parameters<typeof mockApi>[0];

const CLUSTER = 'dev';
const SERVICE = 'web-svc';
const REVISION_URL = '/api/ecs/task-definitions/web/2';
const RUN_API_PATH = clusterApiUrl(CLUSTER, '/tasks');
const VOLUMES_ROLE_ARN = 'arn:aws:iam::000000000000:role/volumes';

function routes(volumes: TaskDefinitionDetail['volumes']): Routes {
  const pickers = workloadPickerRoutes();
  const { taskDefinition } = pickers[REVISION_URL]?.body as {
    taskDefinition: TaskDefinitionDetail;
  };
  return {
    ...pickers,
    [REVISION_URL]: { body: { taskDefinition: { ...taskDefinition, volumes } } },
    '/api/ec2/network/subnets': pickers[`/api/ec2/network/subnets?vpcId=${VPC_ID}`] ?? {},
    '/api/ec2/network/security-groups': { body: { securityGroups: [] } },
    '/api/eventbridge/service-roles': {
      body: {
        roles: [
          { name: 'volumes', arn: VOLUMES_ROLE_ARN, servicePrincipals: ['ecs.amazonaws.com'] },
          { name: 'other', arn: 'arn:other', servicePrincipals: ['ec2.amazonaws.com'] },
        ],
      },
    },
    '/api/ecs/clusters': { body: { clusters: [clusterSummary(CLUSTER)] } },
    [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } },
    [clusterApiUrl(CLUSTER, `/services/${SERVICE}`)]: {
      body: { service: serviceDetail(CLUSTER, SERVICE) },
    },
    [clusterApiUrl(CLUSTER, `/services/${SERVICE}/auto-scaling`)]: NO_AUTO_SCALING_ROUTE,
    [`POST ${RUN_API_PATH}`]: {
      status: 201,
      body: { tasks: [taskSummary(CLUSTER, 'task-1')], failures: [] },
    },
    [clusterApiUrl(CLUSTER, '/tasks?desiredStatus=RUNNING')]: { body: { tasks: [] } },
  };
}

const LAUNCH_VOLUMES = [{ name: 'scratch' }, { name: 'data', configuredAtLaunch: true }];
const RUN_PATH = `${ecsPaths.runTask(CLUSTER)}?taskDefinition=web:2`;

describe('volumes configured at deployment', () => {
  it('should run a task with the EBS volume that the task definition leaves open', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes(LAUNCH_VOLUMES));
    renderApp(RUN_PATH);
    const size = await screen.findByRole('spinbutton', { name: 'Size (GiB)' });
    expect(screen.getByText('data')).toBeInTheDocument();

    // Act
    await user.clear(size);
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Enter a size from 1 to 16384 GiB.')).toBeInTheDocument();
    await user.type(size, '50');
    await user.click(screen.getByRole('button', { name: /^File system type/ }));
    await user.click(await screen.findByRole('option', { name: 'ext4' }));
    await user.click(screen.getByRole('button', { name: /^Infrastructure role/ }));
    expect(screen.queryByRole('option', { name: 'other' })).toBeNull();
    await user.click(await screen.findByRole('option', { name: 'volumes' }));
    await user.click(screen.getByRole('checkbox', { name: /^Delete the volume/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Created 1 task.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RUN_API_PATH)).toEqual([
      expect.objectContaining({
        volume: {
          name: 'data',
          sizeInGiB: 50,
          fileSystemType: 'ext4',
          deleteOnTermination: false,
          infrastructureRoleArn: VOLUMES_ROLE_ARN,
        },
      }),
    ]);
  });

  it('should ask for no volume when the task definition describes them all', async () => {
    // Arrange
    mockApi(routes([{ name: 'data', configuredAtLaunch: false }]));

    // Act
    renderApp(RUN_PATH);

    // Assert
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Task definition revision/ })).toHaveTextContent(
        '2 (LATEST)',
      ),
    );
    expect(await screen.findByText('Task overrides', { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('spinbutton', { name: 'Size (GiB)' })).toBeNull();
  });

  it.each([
    [
      'Create service',
      `${ecsPaths.createService(CLUSTER)}?taskDefinition=web:2`,
      /start without it/,
    ],
    ['Update service', ecsPaths.updateService(CLUSTER, SERVICE), /start without it/],
    [
      'Create scheduled task',
      `${ecsPaths.createScheduledTask(CLUSTER)}?taskDefinition=web:2`,
      /Its tasks will not start/,
    ],
  ])('should warn on %s that the volume is not created', async (_page, path, warning) => {
    // Arrange
    mockApi(routes(LAUNCH_VOLUMES));

    // Act
    renderApp(path);

    // Assert
    const alert = await screen.findByText(warning);
    expect(within(alert).getByText(/the volume data/)).toBeInTheDocument();
  });
});
