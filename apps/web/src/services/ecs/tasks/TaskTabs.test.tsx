import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { ec2Paths } from '../../ec2/ec2-paths';
import { vpcPaths } from '../../vpc/vpc-paths';
import { clusterApiUrl, taskDetail, VPC_ID } from '../clusters/clusters-test-data';
import type { TaskDetail } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';

const CLUSTER = 'dev';
const TASK_ID = '0a1b2c3d4e5f60718293a4b5c6d7e8f9';
const TASK_API_PATH = clusterApiUrl(CLUSTER, `/tasks/${TASK_ID}`);
const LOGS_API_PATH = `${TASK_API_PATH}/logs?limit=100`;
const NETWORK_INTERFACE_API_PATH = '/api/ec2/network-interfaces/eni-0abc1234';

function logEvent(id: string, message: string, containerName = 'web') {
  return {
    id,
    timestamp: '2026-11-20T09:15:00.123Z',
    message,
    containerName,
    taskId: TASK_ID,
    logGroupName: '/ecs/web',
    logStreamName: `ecs/${containerName}/${TASK_ID}`,
  };
}

function renderTab(
  tab: 'logs' | 'networking' | 'volumes',
  routes: Parameters<typeof mockApi>[0] = {},
  task: TaskDetail = taskDetail(CLUSTER, TASK_ID),
) {
  const fetchMock = mockApi({ [TASK_API_PATH]: { body: { task } }, ...routes });
  renderApp(ecsPaths.task(CLUSTER, TASK_ID, tab));
  return fetchMock;
}

describe('TaskPage tabs', () => {
  describe('Logs', () => {
    it('should show the log events and link to the log stream', async () => {
      // Act
      renderTab('logs', {
        [LOGS_API_PATH]: { body: { events: [logEvent('1', 'hello from web')], nextToken: null } },
      });

      // Assert
      const row = await screen.findByRole('row', { name: /hello from web/ });
      expect(row).toHaveTextContent('web');
      expect(screen.getByRole('link', { name: 'View in CloudWatch' })).toHaveAttribute(
        'href',
        cloudwatchPaths.logStream('/ecs/web', `ecs/web/${TASK_ID}`),
      );
      expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    });

    it('should search the events and load more of them', async () => {
      // Arrange
      const user = userEvent.setup();
      renderTab('logs', {
        [LOGS_API_PATH]: { body: { events: [], nextToken: null } },
        [`${LOGS_API_PATH}&filterPattern=error`]: {
          body: { events: [logEvent('1', 'error one')], nextToken: 'more' },
        },
        [`${LOGS_API_PATH}&filterPattern=error&nextToken=more`]: {
          body: { events: [logEvent('2', 'error two')], nextToken: null },
        },
      });
      expect(await screen.findByText('No log events')).toBeInTheDocument();

      // Act
      await user.type(screen.getByRole('searchbox', { name: 'Find log events' }), 'error{Enter}');
      await user.click(await screen.findByRole('button', { name: 'Load more' }));

      // Assert
      expect(await screen.findByText('error two')).toBeInTheDocument();
      expect(screen.getByText('error one')).toBeInTheDocument();
    });

    it('should read one container and only then link to its stream', async () => {
      // Arrange
      const user = userEvent.setup();
      const task = taskDetail(CLUSTER, TASK_ID);
      const [web] = task.containers;
      if (!web) throw new Error('The fixture has one container');
      const proxy = {
        ...web,
        name: 'proxy',
        logConfiguration: { logGroupName: '/ecs/web', streamPrefix: 'ecs/proxy/' },
      };
      renderTab(
        'logs',
        {
          [LOGS_API_PATH]: { body: { events: [logEvent('1', 'from web')], nextToken: null } },
          [`${LOGS_API_PATH}&containerName=proxy`]: {
            body: { events: [logEvent('2', 'from proxy', 'proxy')], nextToken: null },
          },
        },
        { ...task, containers: [web, proxy] },
      );
      expect(await screen.findByText('from web')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'View in CloudWatch' })).toBeDisabled();

      // Act
      await user.click(screen.getByRole('button', { name: /All containers/ }));
      await user.click(await screen.findByRole('option', { name: 'proxy' }));

      // Assert
      expect(await screen.findByText('from proxy')).toBeInTheDocument();
      expect(screen.queryByText('from web')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'View in CloudWatch' })).toHaveAttribute(
        'href',
        cloudwatchPaths.logStream('/ecs/web', `ecs/proxy/${TASK_ID}`),
      );
    });

    it('should say when no container logs to CloudWatch', async () => {
      // Arrange
      const task = taskDetail(CLUSTER, TASK_ID);

      // Act
      renderTab(
        'logs',
        { [LOGS_API_PATH]: { body: { events: [], nextToken: null } } },
        {
          ...task,
          containers: task.containers.map((container) => ({
            ...container,
            logConfiguration: null,
          })),
        },
      );

      // Assert
      expect(await screen.findByText('No log configuration')).toBeInTheDocument();
    });
  });

  describe('Networking', () => {
    it('should show the network interface with its groups and the port mappings', async () => {
      // Act
      renderTab('networking', {
        [NETWORK_INTERFACE_API_PATH]: {
          body: {
            networkInterface: {
              networkInterfaceId: 'eni-0abc1234',
              status: 'in-use',
              vpcId: VPC_ID,
              groups: [{ groupId: 'sg-0def0001', groupName: 'default' }],
              attachment: null,
              macAddress: '02:00:00:00:00:01',
              publicIp: '3.0.0.7',
            },
          },
        },
      });

      // Assert
      expect(await screen.findByText('3.0.0.7')).toBeInTheDocument();
      expect(
        screen.getByText(/does not route traffic to the public IP address/),
      ).toBeInTheDocument();
      expect(screen.getByText('02:00:00:00:00:01')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: VPC_ID })).toHaveAttribute(
        'href',
        vpcPaths.vpc(VPC_ID),
      );
      expect(screen.getByRole('link', { name: 'sg-0def0001 (default)' })).toHaveAttribute(
        'href',
        ec2Paths.securityGroup('sg-0def0001'),
      );
      const mappings = screen.getByRole('table', { name: /Port mappings/ });
      expect(within(mappings).getByRole('row', { name: /web 80 TCP http/ })).toBeInTheDocument();
    });

    it('should keep what ECS knows when the network interface is gone', async () => {
      // Act
      renderTab('networking', {
        [NETWORK_INTERFACE_API_PATH]: {
          status: 404,
          body: errorBody('NOT_FOUND', 'The network interface does not exist.'),
        },
      });

      // Assert
      expect(await screen.findByText('172.31.0.10')).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.queryByRole('link', { name: 'eni-0abc1234' })).not.toBeInTheDocument(),
      );
      expect(screen.getByText('eni-0abc1234')).toBeInTheDocument();
      expect(screen.queryByText('Failed to load network interface')).not.toBeInTheDocument();
    });
  });

  describe('Volumes', () => {
    it('should link an EBS volume and list the mount points', async () => {
      // Act
      renderTab(
        'volumes',
        {},
        taskDetail(CLUSTER, TASK_ID, {
          volumes: [
            { name: 'data', type: 'ebs', resourceId: 'vol-0abc1234', status: 'ATTACHED' },
            { name: 'scratch', type: 'bind', resourceId: null, status: null },
          ],
        }),
      );

      // Assert
      expect(await screen.findByRole('link', { name: 'vol-0abc1234' })).toHaveAttribute(
        'href',
        ec2Paths.volume('vol-0abc1234'),
      );
      const volumes = screen.getByRole('table', { name: /Volumes/ });
      expect(within(volumes).getByRole('row', { name: /scratch Bind mount/ })).toBeInTheDocument();
      const mountPoints = screen.getByRole('table', { name: /Mount points/ });
      expect(
        within(mountPoints).getByRole('row', { name: 'web data /data Yes' }),
      ).toBeInTheDocument();
    });
  });
});
