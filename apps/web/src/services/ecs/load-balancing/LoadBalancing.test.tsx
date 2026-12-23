import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createLoadBalancer,
  createTargetGroup,
} from '../../ec2/load-balancers/load-balancing-test-data';
import {
  clusterApiUrl,
  clusterDetail,
  clusterSummary,
  DEFAULT_SECURITY_GROUP_ID,
  NO_AUTO_SCALING_ROUTE,
  serviceDetail,
  SUBNET_IDS,
  VPC_ID,
  workloadPickerRoutes,
} from '../clusters/clusters-test-data';
import type { ServiceDetail } from '../clusters/clusters-types';
import { ecsPaths } from '../ecs-paths';

type User = ReturnType<typeof userEvent.setup>;
type Routes = Parameters<typeof mockApi>[0];

const CLUSTER = 'dev';
const SERVICE = 'web-svc';
const CREATE_API_PATH = clusterApiUrl(CLUSTER, '/services');
const SERVICE_API_PATH = clusterApiUrl(CLUSTER, `/services/${SERVICE}`);
const LISTENER = {
  listenerId: '2222',
  arn: 'arn:listener',
  protocol: 'HTTP',
  port: 8080,
  defaultActions: [],
};
const ATTACHED: Partial<ServiceDetail> = {
  networkConfiguration: {
    subnets: [...SUBNET_IDS],
    securityGroups: [DEFAULT_SECURITY_GROUP_ID],
    assignPublicIp: true,
  },
  loadBalancers: [
    {
      targetGroupArn: 'arn:web-tg',
      targetGroupName: 'web-tg',
      containerName: 'web',
      containerPort: 80,
    },
  ],
  healthCheckGracePeriodSeconds: 30,
};

function securityGroup(ipProtocol: string, port: number | null) {
  return {
    groupId: DEFAULT_SECURITY_GROUP_ID,
    groupName: 'default',
    inboundRules: [{ ruleId: 'sgr-1', ipProtocol, fromPort: port, toPort: port }],
    outboundRules: [],
  };
}

function routes(service: Partial<ServiceDetail> = {}, extra: Routes = {}): Routes {
  const pickers = workloadPickerRoutes();
  const detail = serviceDetail(CLUSTER, SERVICE, service);
  return {
    ...pickers,
    '/api/ec2/network/subnets': pickers[`/api/ec2/network/subnets?vpcId=${VPC_ID}`] ?? {},
    '/api/ec2/network/security-groups': { body: { securityGroups: [] } },
    '/api/ecs/clusters': { body: { clusters: [clusterSummary(CLUSTER)] } },
    [clusterApiUrl(CLUSTER)]: { body: { cluster: clusterDetail(CLUSTER) } },
    [`/api/ec2/security-groups/${DEFAULT_SECURITY_GROUP_ID}`]: {
      body: { securityGroup: securityGroup('-1', null) },
    },
    '/api/ec2/load-balancers': {
      body: { loadBalancers: [createLoadBalancer({ name: 'front', vpcId: VPC_ID })] },
    },
    '/api/ec2/load-balancers/elbv2/front': {
      body: { loadBalancer: createLoadBalancer({ name: 'front', dnsName: '127.0.0.1:9300' }) },
    },
    '/api/ec2/load-balancers/elbv2/front/listeners': { body: { listeners: [LISTENER] } },
    '/api/ec2/target-groups': {
      body: {
        targetGroups: [
          createTargetGroup({
            name: 'web-tg',
            targetType: 'ip',
            vpcId: VPC_ID,
            loadBalancers: [{ arn: 'arn:front', name: 'front', type: 'application' }],
          }),
        ],
      },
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
  await user.click(screen.getByRole('checkbox', { name: 'Use load balancing' }));
  expect(await screen.findByRole('button', { name: /^Container web 80:80/ })).toBeInTheDocument();
}

function valueOf(label: string): HTMLElement {
  const value = screen.getByText(label).closest('dt')?.nextElementSibling;
  if (!(value instanceof HTMLElement)) throw new Error(`No value for ${label}`);
  return value;
}

async function choose(user: User, field: RegExp, option: RegExp): Promise<void> {
  await user.click(screen.getByRole('button', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('ECS load balancing', () => {
  describe('Create service', () => {
    it('should send a new load balancer, listener and target group', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes());
      await openCreateForm(user);

      // Act
      await user.type(screen.getByRole('textbox', { name: 'Load balancer name' }), 'shop');
      await user.type(screen.getByRole('textbox', { name: 'Target group name' }), 'shop-tasks');
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByText(/has been created successfully/)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)[0]).toMatchObject({
        loadBalancing: {
          type: 'application',
          containerName: 'web',
          containerPort: 80,
          healthCheckGracePeriodSeconds: 0,
          loadBalancer: {
            kind: 'new',
            name: 'shop',
            subnetIds: SUBNET_IDS,
            securityGroupIds: [DEFAULT_SECURITY_GROUP_ID],
          },
          listener: { kind: 'new', port: 80 },
          targetGroup: { kind: 'new', name: 'shop-tasks', vpcId: VPC_ID, healthCheckPath: '/' },
        },
      });
    });

    it('should send the chosen load balancer, listener and target group', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes());
      await openCreateForm(user);

      // Act
      await user.click(screen.getByRole('radio', { name: 'Use an existing load balancer' }));
      await choose(user, /^Load balancer Choose/, /front/);
      await user.click(screen.getByRole('radio', { name: 'Use an existing listener' }));
      await choose(user, /^Existing listener/, /8080/);
      await user.click(screen.getByRole('radio', { name: 'Use an existing target group' }));
      await choose(user, /^Target group name/, /web-tg/);
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByText(/has been created successfully/)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)[0]).toMatchObject({
        loadBalancing: {
          loadBalancer: { kind: 'existing', name: 'front' },
          listener: { kind: 'existing', listenerId: '2222' },
          targetGroup: { kind: 'existing', name: 'web-tg' },
        },
      });
    });

    it('should name the missing choices and send nothing', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes());
      await openCreateForm(user);
      await user.click(screen.getByRole('radio', { name: 'Use an existing load balancer' }));
      await user.click(screen.getByRole('radio', { name: 'Use an existing listener' }));
      await user.click(screen.getByRole('radio', { name: 'Use an existing target group' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(await screen.findByText('Choose a load balancer.')).toBeInTheDocument();
      expect(screen.getByText('Choose a listener.')).toBeInTheDocument();
      expect(screen.getByText('Choose a target group.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', CREATE_API_PATH)).toHaveLength(0);
    });

    it('should warn when no security group lets the container port in', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi(
        routes(
          {},
          {
            [`/api/ec2/security-groups/${DEFAULT_SECURITY_GROUP_ID}`]: {
              body: { securityGroup: securityGroup('tcp', 443) },
            },
          },
        ),
      );

      // Act
      await openCreateForm(user);

      // Assert
      expect(
        await screen.findByText("The load balancer can't reach the tasks"),
      ).toBeInTheDocument();
    });
  });

  describe('Update service', () => {
    async function openUpdateForm(): Promise<void> {
      renderApp(ecsPaths.updateService(CLUSTER, SERVICE));
      await screen.findByRole('heading', { level: 1, name: `Update ${SERVICE}` });
    }

    it('should keep the load balancer and send a new grace period', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes(ATTACHED));
      await openUpdateForm();
      const gracePeriod = screen.getByRole('spinbutton', { name: 'Health check grace period' });

      // Act
      expect(gracePeriod).toHaveValue(30);
      await user.clear(gracePeriod);
      await user.type(gracePeriod, '60');
      await user.click(screen.getByRole('button', { name: 'Update' }));

      // Assert
      expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
      const [body] = getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH);
      expect(body).toMatchObject({ healthCheckGracePeriodSeconds: 60 });
      expect(body).not.toHaveProperty('loadBalancing');
    });

    it('should send null when load balancing is turned off', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes(ATTACHED));
      await openUpdateForm();

      // Act
      await user.click(screen.getByRole('radio', { name: /^Turn off load balancing/ }));
      await user.click(screen.getByRole('button', { name: 'Update' }));

      // Assert
      expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)[0]).toMatchObject({
        loadBalancing: null,
      });
    });

    it('should send another load balancer in place of the current one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(routes(ATTACHED));
      await openUpdateForm();

      // Act
      await user.click(screen.getByRole('radio', { name: /^Use another target group/ }));
      await user.type(screen.getByRole('textbox', { name: 'Load balancer name' }), 'shop');
      await user.type(screen.getByRole('textbox', { name: 'Target group name' }), 'shop-tasks');
      await user.click(screen.getByRole('button', { name: 'Update' }));

      // Assert
      expect(await screen.findByText(`Service ${SERVICE} has been updated.`)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', SERVICE_API_PATH)[0]).toMatchObject({
        loadBalancing: {
          loadBalancer: { kind: 'new', name: 'shop' },
          targetGroup: { kind: 'new', name: 'shop-tasks', vpcId: VPC_ID },
          // Starts with the period of the service
          healthCheckGracePeriodSeconds: 30,
        },
      });
    });
  });

  describe('Health and metrics tab', () => {
    const TARGETS_PATH = '/api/ec2/target-groups/web-tg/targets';
    const TARGET_GROUP_PATH = '/api/ec2/target-groups/web-tg';

    function target(id: string, state: string) {
      return { id, port: 80, availabilityZone: null, state, reason: null, description: null };
    }

    it("should count the targets of the service's target group", async () => {
      // Arrange
      mockApi(
        routes(ATTACHED, {
          [TARGET_GROUP_PATH]: {
            body: {
              targetGroup: createTargetGroup({
                name: 'web-tg',
                loadBalancers: [{ arn: 'arn:front', name: 'front', type: 'application' }],
              }),
            },
          },
          [TARGETS_PATH]: {
            body: {
              targets: [
                target('172.31.0.1', 'healthy'),
                target('172.31.0.2', 'healthy'),
                target('172.31.0.3', 'unhealthy'),
                target('172.31.0.4', 'initial'),
              ],
            },
          },
        }),
      );

      // Act
      renderApp(ecsPaths.service(CLUSTER, SERVICE, 'metrics'));

      // Assert
      expect(await screen.findByText('1 Initial')).toBeInTheDocument();
      expect(valueOf('Healthy targets')).toHaveTextContent('2');
      expect(valueOf('Unhealthy targets')).toHaveTextContent('1');
      expect(screen.getByRole('link', { name: 'web-tg' })).toHaveAttribute(
        'href',
        '/ec2/target-groups/web-tg',
      );
      expect(await screen.findByText('127.0.0.1:9300')).toBeInTheDocument();
    });

    it('should show why the health could not be read', async () => {
      // Arrange
      mockApi(
        routes(ATTACHED, {
          [TARGET_GROUP_PATH]: {
            status: 404,
            body: errorBody('TargetGroupNotFound', 'One or more target groups not found.'),
          },
        }),
      );

      // Act
      renderApp(ecsPaths.service(CLUSTER, SERVICE, 'metrics'));

      // Assert
      expect(await screen.findByText('Failed to load load balancer health')).toBeInTheDocument();
    });

    it('should show no health block for a service without load balancing', async () => {
      // Arrange
      mockApi(routes());

      // Act
      renderApp(ecsPaths.service(CLUSTER, SERVICE, 'metrics'));

      // Assert
      expect(await screen.findByRole('heading', { name: 'Metrics' })).toBeInTheDocument();
      expect(screen.queryByText('Load balancer health')).not.toBeInTheDocument();
    });
  });
});
