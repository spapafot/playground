import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  createClassicLoadBalancer,
  createInstanceOption,
  createLoadBalancer,
  createTargetGroup,
  GROUP_ID,
  INSTANCE_ID,
  loadBalancingUrls,
  networkLookups,
  SUBNET_A,
  SUBNET_B,
  TG_ARN,
} from './load-balancing-test-data';

type User = ReturnType<typeof userEvent.setup>;

function mockFormApi() {
  return mockApi({
    ...networkLookups,
    [loadBalancingUrls.targetGroups]: {
      body: {
        targetGroups: [
          createTargetGroup(),
          createTargetGroup({ name: 'udp-tg', arn: `${TG_ARN}-udp`, protocol: 'UDP' }),
        ],
      },
    },
    [loadBalancingUrls.instances]: { body: { instances: [createInstanceOption()] } },
    [`POST ${loadBalancingUrls.loadBalancers}`]: {
      status: 201,
      body: { loadBalancer: createLoadBalancer() },
    },
    [`POST ${loadBalancingUrls.classicCreate}`]: {
      status: 201,
      body: { loadBalancer: createClassicLoadBalancer() },
    },
    [loadBalancingUrls.elbv2('web')]: { body: { loadBalancer: createLoadBalancer() } },
    [loadBalancingUrls.elbv2('web', '/listeners')]: { body: { listeners: [] } },
    [loadBalancingUrls.classic('old')]: { body: { loadBalancer: createClassicLoadBalancer() } },
  });
}

async function chooseTargetGroup(user: User, name: string) {
  await user.click(screen.getByRole('button', { name: /Select a target group/ }));
  await user.click(await screen.findByRole('option', { name: new RegExp(name) }));
}

async function checkZones(user: User, ...zones: string[]) {
  for (const zone of zones) {
    await user.click(screen.getByRole('checkbox', { name: new RegExp(zone) }));
  }
}

describe('Compare and select load balancer type', () => {
  it('should open the Application form from its Create button', async () => {
    // Arrange
    const user = userEvent.setup();
    mockFormApi();
    renderApp(ec2Paths.createLoadBalancer);

    // Act
    await user.click(
      await screen.findByRole('button', { name: 'Create Application Load Balancer' }),
    );

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create Application Load Balancer' }),
    ).toBeInTheDocument();
  });
});

describe('Create Application Load Balancer', () => {
  it('should send the name, two subnets, the default security group and the listener', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFormApi();
    renderApp(ec2Paths.createApplicationLoadBalancer);
    await user.type(await screen.findByLabelText('Load balancer name'), 'web');
    await screen.findByRole('checkbox', { name: /us-east-1b/ });
    await checkZones(user, 'us-east-1a', 'us-east-1b');
    await screen.findByRole('button', { name: /Remove default/ });
    await chooseTargetGroup(user, 'web-tg');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    expect(await screen.findByText('Successfully created load balancer: web')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.loadBalancers)).toEqual([
      {
        name: 'web',
        type: 'application',
        scheme: 'internet-facing',
        ipAddressType: 'ipv4',
        subnetIds: [SUBNET_A, SUBNET_B],
        securityGroupIds: [GROUP_ID],
        listeners: [
          {
            protocol: 'HTTP',
            port: 80,
            action: { type: 'forward', targetGroups: [{ arn: TG_ARN }] },
          },
        ],
        tags: [],
      },
    ]);
  });

  it('should ask for two Availability Zones and a target group', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFormApi();
    renderApp(ec2Paths.createApplicationLoadBalancer);
    await user.type(await screen.findByLabelText('Load balancer name'), 'web');
    await screen.findByRole('checkbox', { name: /us-east-1a/ });
    await checkZones(user, 'us-east-1a');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    expect(await screen.findByText('Select at least two Availability Zones.')).toBeInTheDocument();
    expect(screen.getByText('Choose a target group.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.loadBalancers)).toEqual([]);
  });

  it('should send an HTTP listener that redirects to HTTPS without a target group', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFormApi();
    renderApp(ec2Paths.createApplicationLoadBalancer);
    await user.type(await screen.findByLabelText('Load balancer name'), 'web');
    await screen.findByRole('checkbox', { name: /us-east-1b/ });
    await checkZones(user, 'us-east-1a', 'us-east-1b');
    await screen.findByRole('button', { name: /Remove default/ });

    // Act
    await user.click(screen.getByRole('radio', { name: 'Redirect to URL' }));
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    expect(await screen.findByText('Successfully created load balancer: web')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.loadBalancers)).toMatchObject([
      {
        listeners: [
          {
            protocol: 'HTTP',
            port: 80,
            action: {
              type: 'redirect',
              protocol: 'HTTPS',
              host: '#{host}',
              port: '443',
              path: '/#{path}',
              query: '#{query}',
              statusCode: 'HTTP_301',
            },
          },
        ],
      },
    ]);
  });
});

describe('Create Network Load Balancer', () => {
  it('should offer only target groups with the listener protocol', async () => {
    // Arrange
    const user = userEvent.setup();
    mockFormApi();
    renderApp(ec2Paths.createNetworkLoadBalancer);
    await screen.findByRole('heading', { level: 1, name: 'Create Network Load Balancer' });
    await user.click(screen.getByRole('button', { name: /Protocol TCP/ }));
    await user.click(await screen.findByRole('option', { name: 'UDP' }));

    // Act
    await user.click(screen.getByRole('button', { name: /Select a target group/ }));

    // Assert
    expect(await screen.findByRole('option', { name: /udp-tg/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /web-tg/ })).not.toBeInTheDocument();
  });
});

describe('Create Classic Load Balancer', () => {
  it('should send the listener, health check, instances and attributes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFormApi();
    renderApp(ec2Paths.createClassicLoadBalancer);
    await user.type(await screen.findByLabelText('Load balancer name'), 'old');
    await screen.findByRole('checkbox', { name: /us-east-1a/ });
    await checkZones(user, 'us-east-1a');
    await screen.findByRole('button', { name: /Remove default/ });
    await user.click(screen.getByRole('button', { name: 'Add instances' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add instances' }));
    await user.click(await dialog.findByRole('checkbox', { name: `Select ${INSTANCE_ID}` }));
    await user.click(dialog.getByRole('button', { name: 'Confirm' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.classicCreate)).toEqual([
        {
          name: 'old',
          scheme: 'internet-facing',
          subnetIds: [SUBNET_A],
          securityGroupIds: [GROUP_ID],
          listeners: [{ protocol: 'HTTP', port: 80, instanceProtocol: 'HTTP', instancePort: 80 }],
          healthCheck: {
            target: 'HTTP:80/index.html',
            timeout: 2,
            interval: 5,
            unhealthyThreshold: 2,
            healthyThreshold: 10,
          },
          instanceIds: [INSTANCE_ID],
          attributes: {
            crossZoneLoadBalancing: true,
            connectionDraining: { enabled: true, timeout: 300 },
          },
          tags: [],
        },
      ]),
    );
    expect(await screen.findByText('Successfully created load balancer: old')).toBeInTheDocument();
  });
});
