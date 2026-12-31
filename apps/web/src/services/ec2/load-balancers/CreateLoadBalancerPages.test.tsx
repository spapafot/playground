import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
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
  VPC_ID,
} from './load-balancing-test-data';

type User = ReturnType<typeof userEvent.setup>;

function mockFormApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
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
    ...extraRoutes,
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

describe('Create a load balancer with a taken name', () => {
  const MESSAGE = "A load balancer named 'web' already exists. Enter another name.";
  const taken = {
    status: 409,
    body: { error: { code: 'DuplicateLoadBalancerName', message: MESSAGE } },
  };

  it.each([
    ['Network', ec2Paths.createNetworkLoadBalancer, loadBalancingUrls.loadBalancers],
    ['Classic', ec2Paths.createClassicLoadBalancer, loadBalancingUrls.classicCreate],
  ])('should say it at the name field of the %s form', async (_type, path, url) => {
    // Arrange
    const user = userEvent.setup();
    mockFormApi({ [`POST ${url}`]: taken });
    renderApp(path);
    const nameField = await screen.findByLabelText('Load balancer name');
    await user.type(nameField, 'web');
    await screen.findByRole('checkbox', { name: /us-east-1a/ });
    await checkZones(user, 'us-east-1a');
    await screen.findByRole('button', { name: /Remove default/ });
    if (url === loadBalancingUrls.loadBalancers) {
      await user.click(screen.getByLabelText('Protocol'));
      await user.click(await screen.findByRole('option', { name: 'UDP' }));
      await chooseTargetGroup(user, 'udp-tg');
    }

    // Act
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    await waitFor(() => expect(nameField).toHaveAccessibleDescription(new RegExp(MESSAGE)));
    await waitFor(() => expect(nameField).toHaveFocus());
    expect(screen.queryByText('Failed to create load balancer')).not.toBeInTheDocument();

    // Act
    await user.type(nameField, '2');

    // Assert
    expect(nameField).not.toHaveAccessibleDescription(new RegExp(MESSAGE));
  });
});

describe('Create a dualstack or protected Application Load Balancer', () => {
  const subnetsUrl = `/api/ec2/network/subnets?vpcId=${VPC_ID}`;

  it('should offer only zones with an IPv6 subnet once dualstack is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const { subnets } = networkLookups[subnetsUrl]?.body as {
      subnets: Array<{ subnetId: string }>;
    };
    mockFormApi({
      [subnetsUrl]: {
        body: {
          subnets: subnets.map((subnet) => ({
            ...subnet,
            ipv6CidrBlock: subnet.subnetId === SUBNET_A ? '2001:db8:0:1::/64' : null,
          })),
        },
      },
    });
    renderApp(ec2Paths.createApplicationLoadBalancer);
    await screen.findByRole('checkbox', { name: /us-east-1b/ });
    await checkZones(user, 'us-east-1a', 'us-east-1b');

    // Act
    await user.click(screen.getByRole('radio', { name: 'Dualstack' }));

    // Assert
    expect(screen.getByRole('checkbox', { name: /us-east-1a/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /us-east-1b/ })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: /us-east-1b/ })).toBeDisabled();
    expect(screen.getByText('IP address type: Dualstack')).toBeInTheDocument();
  });

  it('should leave "without public IPv4" when the scheme becomes internal', async () => {
    // Arrange
    const user = userEvent.setup();
    mockFormApi();
    renderApp(ec2Paths.createApplicationLoadBalancer);
    await user.click(await screen.findByRole('radio', { name: 'Dualstack without public IPv4' }));

    // Act
    await user.click(screen.getByRole('radio', { name: /Internal/ }));

    // Assert
    expect(screen.getByRole('radio', { name: 'Dualstack' })).toBeChecked();
    expect(
      screen.queryByRole('radio', { name: 'Dualstack without public IPv4' }),
    ).not.toBeInTheDocument();
  });

  it('should send the chosen web ACL', async () => {
    // Arrange
    const user = userEvent.setup();
    const webAclArn = 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shield/1111';
    const fetchMock = mockFormApi({
      '/api/waf/web-acls/options?scope=REGIONAL': {
        body: { webAcls: [{ name: 'shield', arn: webAclArn, description: null }] },
      },
    });
    renderApp(ec2Paths.createApplicationLoadBalancer);
    await user.type(await screen.findByLabelText('Load balancer name'), 'web');
    await screen.findByRole('checkbox', { name: /us-east-1b/ });
    await checkZones(user, 'us-east-1a', 'us-east-1b');
    await screen.findByRole('button', { name: /Remove default/ });
    await chooseTargetGroup(user, 'web-tg');
    await user.click(screen.getByRole('checkbox', { name: /^AWS Web Application Firewall/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));
    expect(await screen.findByText('Choose a web ACL.')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: /Select a web ACL/ }));
    await user.click(await screen.findByRole('option', { name: 'shield' }));
    expect(screen.getByText('AWS WAF: shield')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    expect(await screen.findByText('Successfully created load balancer: web')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.loadBalancers)).toMatchObject([
      { webAclArn },
    ]);
  });
});

describe('CloudFront in front of a new Application Load Balancer', () => {
  const DISTRIBUTIONS_URL = '/api/cloudfront/distributions';
  const CLOUDFRONT = { name: /^Amazon CloudFront/ };

  async function fillForm(user: User) {
    renderApp(ec2Paths.createApplicationLoadBalancer);
    await user.type(await screen.findByLabelText('Load balancer name'), 'web');
    await screen.findByRole('checkbox', { name: /us-east-1b/ });
    await checkZones(user, 'us-east-1a', 'us-east-1b');
    await screen.findByRole('button', { name: /Remove default/ });
    await chooseTargetGroup(user, 'web-tg');
    await user.click(screen.getByRole('checkbox', CLOUDFRONT));
  }

  it('should create a distribution with the new load balancer as its origin', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFormApi({
      [`POST ${DISTRIBUTIONS_URL}`]: { status: 201, body: { distribution: { id: 'E1WEB' } } },
    });
    await fillForm(user);
    expect(
      screen.getByText('Amazon CloudFront: New distribution with a web ACL'),
    ).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    expect(await screen.findByText('Successfully created load balancer: web')).toBeInTheDocument();
    const { dnsName } = createLoadBalancer();
    expect(getRequestBodies(fetchMock, 'POST', DISTRIBUTIONS_URL)).toMatchObject([
      {
        name: 'web',
        origin: { id: dnsName, kind: 'custom', domainName: dnsName, protocolPolicy: 'http-only' },
        behavior: { targetOriginId: dnsName, allowedMethods: expect.arrayContaining(['POST']) },
        webAcl: { kind: 'recommended', isMonitoring: false },
        grantsOriginAccess: false,
      },
    ]);
  });

  it('should open the load balancer and say so when only the distribution was refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFormApi({
      [`POST ${DISTRIBUTIONS_URL}`]: {
        status: 400,
        body: errorBody('TooManyDistributions', 'You have too many distributions.'),
      },
    });
    await fillForm(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    expect(
      await screen.findByText('The load balancer web is there without a CloudFront distribution'),
    ).toBeInTheDocument();
    expect(screen.getByText('You have too many distributions.')).toBeInTheDocument();
    expect(screen.getByText('Successfully created load balancer: web')).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Integrations' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', loadBalancingUrls.loadBalancers)).toHaveLength(1);
  });

  it('should create none for an internal load balancer, also when it was chosen before', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFormApi();
    await fillForm(user);

    // Act
    await user.click(screen.getByRole('radio', { name: /^Internal/ }));
    const cloudFront = screen.getByRole('checkbox', CLOUDFRONT);
    expect(cloudFront).toBeDisabled();
    expect(cloudFront).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Create load balancer' }));

    // Assert
    expect(await screen.findByText('Successfully created load balancer: web')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', DISTRIBUTIONS_URL)).toEqual([]);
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
