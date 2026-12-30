import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { sampleRow } from '../../cloudfront/cloudfront-test-data';
import { ec2Paths } from '../ec2-paths';
import {
  createClassicLoadBalancer,
  createDefaultRule,
  createListener,
  createLoadBalancer,
  createRule,
  GROUP_ID,
  loadBalancingUrls,
  networkLookups,
  SUBNET_A,
  SUBNET_B,
  TG_ARN,
  VPC_ID,
} from './load-balancing-test-data';
import type { LoadBalancerSummary, WebAclSummary } from './load-balancer-types';

type User = ReturnType<typeof userEvent.setup>;

const SUBNETS_URL = `/api/ec2/network/subnets?vpcId=${VPC_ID}`;
const WEB_ACLS_URL = `${loadBalancingUrls.loadBalancers}/web-acls`;
const WEB_ACL: WebAclSummary = {
  name: 'shield',
  arn: 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/shield/1111',
  description: null,
};

/** The two default subnets; the given ones have an IPv6 CIDR block. */
function subnetsWithIpv6(...subnetIds: string[]) {
  const { subnets } = networkLookups[SUBNETS_URL]?.body as { subnets: Array<{ subnetId: string }> };
  return {
    body: {
      subnets: subnets.map((subnet) => ({
        ...subnet,
        ipv6CidrBlock: subnetIds.includes(subnet.subnetId) ? '2001:db8:0:1::/64' : null,
      })),
    },
  };
}

function mockDetailApi(
  extraRoutes: Parameters<typeof mockApi>[0] = {},
  overrides: Partial<LoadBalancerSummary> = {},
) {
  return mockApi({
    ...networkLookups,
    [loadBalancingUrls.elbv2('web')]: { body: { loadBalancer: createLoadBalancer(overrides) } },
    [loadBalancingUrls.elbv2('web', '/listeners')]: { body: { listeners: [] } },
    [loadBalancingUrls.elbv2('web', '/url')]: { body: { url: null } },
    [WEB_ACLS_URL]: { body: { webAcls: [WEB_ACL] } },
    '/api/cloudfront/distributions': { body: { distributions: [] } },
    ...extraRoutes,
  });
}

async function openAction(user: User, name: string) {
  await user.click(await screen.findByRole('button', { name: 'Actions' }));
  await user.click(await screen.findByRole('menuitem', { name }));
  return within(await screen.findByRole('dialog', { name }));
}

describe('Edit security groups', () => {
  it.each([
    { type: 'application', url: loadBalancingUrls.elbv2('web', '/security-groups') },
    { type: 'classic', url: loadBalancingUrls.classic('old', '/security-groups') },
  ])('should send only the added and removed groups of $type', async ({ type, url }) => {
    // Arrange
    const user = userEvent.setup();
    const isClassic = type === 'classic';
    const loadBalancer = createClassicLoadBalancer({ securityGroups: ['sg-0a'] });
    const fetchMock = mockDetailApi(
      {
        [loadBalancingUrls.classic('old')]: { body: { loadBalancer } },
        [`PATCH ${url}`]: { status: 204 },
      },
      { securityGroups: ['sg-0a'] },
    );
    renderApp(ec2Paths.loadBalancer(isClassic ? 'old' : 'web', { classic: isClassic }));
    const dialog = await openAction(user, 'Edit security groups');

    // Act
    await user.click(dialog.getByRole('button', { name: /Security groups/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(GROUP_ID) }));
    await user.click(dialog.getByRole('button', { name: /Remove sg-0a/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated security groups.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', url)).toEqual([
      { addedGroupIds: [GROUP_ID], removedGroupIds: ['sg-0a'] },
    ]);
  });
});

describe('Edit attributes', () => {
  it('should leave an attribute alone that changed since the page loaded', async () => {
    // Arrange
    const user = userEvent.setup();
    const attributesUrl = loadBalancingUrls.elbv2('web', '/attributes');
    let idleTimeout = '60';
    const fetchMock = mockDetailApi({
      [attributesUrl]: () => ({
        body: { attributes: [{ key: 'idle_timeout.timeout_seconds', value: idleTimeout }] },
      }),
      [`PUT ${attributesUrl}`]: { status: 204 },
    });
    renderApp(ec2Paths.loadBalancer('web'));
    await user.click(await screen.findByRole('tab', { name: 'Attributes' }));
    await screen.findByText('60 seconds');
    idleTimeout = '90';
    const dialog = await openAction(user, 'Edit load balancer attributes');
    await screen.findByText('90 seconds');

    // Act
    const [deletionProtection] = dialog.getAllByRole('checkbox');
    await user.click(deletionProtection!);
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated the attributes.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', attributesUrl)).toEqual([
      { attributes: [{ key: 'deletion_protection.enabled', value: 'true' }] },
    ]);
  });

  it('should send only the changed setting of a Classic Load Balancer', async () => {
    // Arrange
    const user = userEvent.setup();
    const attributesUrl = loadBalancingUrls.classic('old', '/attributes');
    const fetchMock = mockDetailApi({
      [loadBalancingUrls.classic('old')]: { body: { loadBalancer: createClassicLoadBalancer() } },
      [attributesUrl]: {
        body: {
          attributes: {
            crossZoneLoadBalancing: true,
            connectionDraining: { enabled: true, timeout: 300 },
            idleTimeout: 60,
          },
        },
      },
      [`PATCH ${attributesUrl}`]: { status: 204 },
    });
    renderApp(ec2Paths.loadBalancer('old', { classic: true }));
    const dialog = await openAction(user, 'Edit load balancer attributes');
    const idleTimeout = await dialog.findByLabelText(/idle timeout/i);

    // Act
    await user.clear(idleTimeout);
    await user.type(idleTimeout, '90');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', attributesUrl)).toEqual([{ idleTimeout: 90 }]),
    );
  });
});

describe('Edit health check of a Classic Load Balancer', () => {
  it('should send only the changed setting', async () => {
    // Arrange
    const user = userEvent.setup();
    const healthCheckUrl = loadBalancingUrls.classic('old', '/health-check');
    const fetchMock = mockDetailApi({
      [loadBalancingUrls.classic('old')]: { body: { loadBalancer: createClassicLoadBalancer() } },
      [`PATCH ${healthCheckUrl}`]: { status: 204 },
    });
    renderApp(ec2Paths.loadBalancer('old', { classic: true }));
    await user.click(await screen.findByRole('tab', { name: 'Health checks' }));
    await user.click(await screen.findByRole('button', { name: /^Edit/ }));
    const dialog = within(await screen.findByRole('dialog', { name: /health check/i }));
    const interval = dialog.getByLabelText(/^Interval/);

    // Act
    await user.clear(interval);
    await user.type(interval, '30');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', healthCheckUrl)).toEqual([
        { healthCheck: { interval: 30 } },
      ]),
    );
  });
});

describe('Edit subnets', () => {
  it('should send only the subnet of the zone that was cleared', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi(
      { [`PATCH ${loadBalancingUrls.elbv2('web', '/subnets')}`]: { status: 204 } },
      { type: 'network' },
    );
    renderApp(ec2Paths.loadBalancer('web'));
    const dialog = await openAction(user, 'Edit subnets');

    // Act
    await user.click(await dialog.findByRole('checkbox', { name: /us-east-1a/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated subnets.')).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PATCH', loadBalancingUrls.elbv2('web', '/subnets')),
    ).toEqual([{ addedSubnetIds: [], removedSubnetIds: [SUBNET_A] }]);
  });

  it('should keep two zones for an Application Load Balancer', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi();
    renderApp(ec2Paths.loadBalancer('web'));
    const dialog = await openAction(user, 'Edit subnets');

    // Act
    await user.click(await dialog.findByRole('checkbox', { name: /us-east-1a/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await dialog.findByText('Select at least two Availability Zones.')).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PATCH', loadBalancingUrls.elbv2('web', '/subnets')),
    ).toEqual([]);
  });

  it('should edit the subnets of a Classic Load Balancer, which has no IP address type', async () => {
    // Arrange
    const user = userEvent.setup();
    const subnetsPath = loadBalancingUrls.classic('old', '/subnets');
    const fetchMock = mockDetailApi({
      [loadBalancingUrls.classic('old')]: { body: { loadBalancer: createClassicLoadBalancer() } },
      [`PATCH ${subnetsPath}`]: { status: 204 },
    });
    renderApp(ec2Paths.loadBalancer('old', { classic: true }));
    const dialog = await openAction(user, 'Edit subnets');

    // Act
    await user.click(await dialog.findByRole('checkbox', { name: /us-east-1b/ }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated subnets.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', subnetsPath)).toEqual([
      { addedSubnetIds: [], removedSubnetIds: [SUBNET_B] },
    ]);
  });

  it('should not let a Gateway Load Balancer lose a zone', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailApi(
      {},
      {
        type: 'gateway',
        availabilityZones: [{ zoneName: 'us-east-1a', subnetId: SUBNET_A }],
      },
    );
    renderApp(ec2Paths.loadBalancer('web'));

    // Act
    const dialog = await openAction(user, 'Edit subnets');

    // Assert
    expect(await dialog.findByRole('checkbox', { name: /us-east-1a/ })).toBeDisabled();
    expect(dialog.getByRole('checkbox', { name: /us-east-1b/ })).toBeEnabled();
  });
});

describe('Edit IP address type', () => {
  it('should say which subnets keep the load balancer from being dualstack', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailApi({ [SUBNETS_URL]: subnetsWithIpv6(SUBNET_A) });
    renderApp(ec2Paths.loadBalancer('web'));

    // Act
    const dialog = await openAction(user, 'Edit IP address type');

    // Assert
    expect(await dialog.findByRole('radio', { name: 'Dualstack' })).toBeDisabled();
    expect(
      dialog.getAllByText(new RegExp(`These subnets have no IPv6 CIDR block: ${SUBNET_B}\\.`)),
    ).toHaveLength(2);
  });

  it('should save dualstack when every subnet has an IPv6 CIDR block', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi({
      [SUBNETS_URL]: subnetsWithIpv6(SUBNET_A, SUBNET_B),
      [`PUT ${loadBalancingUrls.elbv2('web', '/ip-address-type')}`]: { status: 204 },
    });
    renderApp(ec2Paths.loadBalancer('web'));
    const dialog = await openAction(user, 'Edit IP address type');

    // Act
    await user.click(await dialog.findByRole('radio', { name: 'Dualstack' }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully updated IP address type.')).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', loadBalancingUrls.elbv2('web', '/ip-address-type')),
    ).toEqual([{ ipAddressType: 'dualstack' }]);
  });
});

describe('Integrations tab', () => {
  const webAclUrl = loadBalancingUrls.elbv2('web', '/web-acl');

  it('should associate a web ACL', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi({
      [webAclUrl]: { body: { webAcl: null } },
      [`PUT ${webAclUrl}`]: { status: 204 },
    });
    renderApp(ec2Paths.loadBalancer('web'));
    await user.click(await screen.findByRole('tab', { name: 'Integrations' }));
    expect(await screen.findByText('No web ACL')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Associate web ACL' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Associate web ACL' }));

    // Act
    await user.click(await dialog.findByRole('button', { name: /Select a web ACL/ }));
    await user.click(await screen.findByRole('option', { name: 'shield' }));
    await user.click(dialog.getByRole('button', { name: 'Associate web ACL' }));

    // Assert
    expect(await screen.findByText('Successfully associated the web ACL.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', webAclUrl)).toEqual([{ webAclArn: WEB_ACL.arn }]);
  });

  it('should lead to a new web ACL when there are none', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailApi({
      [webAclUrl]: { body: { webAcl: null } },
      [WEB_ACLS_URL]: { body: { webAcls: [] } },
    });
    renderApp(ec2Paths.loadBalancer('web'));
    await user.click(await screen.findByRole('tab', { name: 'Integrations' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Associate web ACL' }));

    // Assert
    expect(await screen.findByText('There are no regional web ACLs.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Create web ACL/ })).toHaveAttribute(
      'href',
      '/waf/web-acls/create',
    );
  });

  it('should list only the distributions with the load balancer as an origin', async () => {
    // Arrange
    const user = userEvent.setup();
    const dnsName = createLoadBalancer().dnsName!;
    mockDetailApi({
      [webAclUrl]: { body: { webAcl: null } },
      '/api/cloudfront/distributions': {
        body: {
          distributions: [
            { ...sampleRow, id: 'E1WEB', originDomainNames: ['shop.test', dnsName] },
            { ...sampleRow, id: 'E1OTHER', originDomainNames: [`${dnsName}1`] },
          ],
        },
      },
    });
    renderApp(ec2Paths.loadBalancer('web'));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Integrations' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'E1WEB' })).toHaveAttribute(
      'href',
      '/cloudfront/distributions/E1WEB',
    );
    expect(screen.queryByText('E1OTHER')).not.toBeInTheDocument();
  });

  it('should link the web ACL and keep it chosen when the list cannot be loaded', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi({
      [webAclUrl]: { body: { webAcl: WEB_ACL } },
      [WEB_ACLS_URL]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Gone.') },
      [`PUT ${webAclUrl}`]: { status: 204 },
    });
    renderApp(ec2Paths.loadBalancer('web'));
    await user.click(await screen.findByRole('tab', { name: 'Integrations' }));
    expect(await screen.findByRole('link', { name: 'shield' })).toHaveAttribute(
      'href',
      '/waf/web-acls?webAcl=regional%2Fshield%2F1111',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Change web ACL' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Change web ACL' }));
    expect(await dialog.findByRole('button', { name: /shield/ })).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Successfully associated the web ACL.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', webAclUrl)).toEqual([{ webAclArn: WEB_ACL.arn }]);
  });

  it('should disassociate the web ACL after a confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi({
      [webAclUrl]: { body: { webAcl: WEB_ACL } },
      [`PUT ${webAclUrl}`]: { status: 204 },
    });
    renderApp(ec2Paths.loadBalancer('web'));
    await user.click(await screen.findByRole('tab', { name: 'Integrations' }));
    await user.click(await screen.findByRole('button', { name: 'Disassociate web ACL' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Disassociate web ACL' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Disassociate web ACL' }));

    // Assert
    expect(
      await screen.findByText('Successfully disassociated the web ACL shield.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', webAclUrl)).toEqual([{ webAclArn: null }]);
  });

  it('should be there for Application Load Balancers only', async () => {
    // Arrange
    mockDetailApi({}, { type: 'network' });

    // Act
    renderApp(ec2Paths.loadBalancer('web'));

    // Assert
    expect(await screen.findByRole('tab', { name: 'Monitoring' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Integrations' })).not.toBeInTheDocument();
  });
});

describe('Monitoring tab', () => {
  const NOW = new Date('2026-12-23T12:00:00.000Z');
  const HOUR_MS = 3_600_000;
  const metricsUrl = (hours: number) =>
    loadBalancingUrls.elbv2(
      'web',
      `/metrics?startTime=${NOW.getTime() - hours * HOUR_MS}&endTime=${NOW.getTime()}&period=60`,
    );
  const metrics = [
    { id: 'requests', label: 'Requests', points: [] },
    {
      id: 'unhealthyHosts0',
      label: 'web-tg',
      points: [{ timestamp: '2026-12-23T11:50:00.000Z', value: 1 }],
    },
  ];

  beforeEach(() => {
    // Only Date is faked: the graphs ask for a window that ends now, and timers must keep running
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should graph the hosts per target group and read the chosen range', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi({
      [metricsUrl(1)]: { body: { metrics } },
      [metricsUrl(3)]: { body: { metrics } },
    });
    renderApp(ec2Paths.loadBalancer('web'));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));
    const unhealthyHosts = within(await screen.findByRole('region', { name: 'Unhealthy hosts' }));
    await user.click(screen.getByRole('button', { name: '3h' }));

    // Assert
    expect(await unhealthyHosts.findByText('web-tg')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Requests' })).getByText('No data available.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(metricsUrl(3)),
    );
  });

  it('should leave out the request graphs of a Network Load Balancer', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailApi({ [metricsUrl(1)]: { body: { metrics: [] } } }, { type: 'network' });
    renderApp(ec2Paths.loadBalancer('web'));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));

    // Assert
    expect(await screen.findByRole('region', { name: 'Healthy hosts' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Requests' })).not.toBeInTheDocument();
  });
});

describe('Resource map tab', () => {
  const rule = createRule();
  const fixedRule = {
    ...createDefaultRule(),
    actions: [
      {
        type: 'fixed-response',
        targetGroups: [],
        stickinessSeconds: null,
        redirect: null,
        fixedResponse: { statusCode: '404', contentType: null, messageBody: null },
      },
    ],
  };
  const resourceMap = {
    listeners: [{ ...createListener(), rules: [rule, fixedRule] }],
    targetGroups: [
      {
        arn: TG_ARN,
        name: 'web-tg',
        targetType: 'ip',
        protocol: 'HTTP',
        port: 80,
        targets: [
          { id: '172.31.0.5', port: 80, state: 'healthy', description: null },
          { id: '172.31.0.6', port: 80, state: 'unhealthy', description: 'Request timed out' },
        ],
      },
    ],
  };

  async function openMap(user: User, body: unknown = { resourceMap }) {
    mockDetailApi({ [loadBalancingUrls.elbv2('web', '/resource-map')]: { body } });
    renderApp(ec2Paths.loadBalancer('web'));
    await user.click(await screen.findByRole('tab', { name: 'Resource map' }));
    return within(await screen.findByRole('region', { name: /^Targets \(/ }));
  }

  it('should list the listeners, rules, target groups and targets with their health', async () => {
    // Arrange
    const user = userEvent.setup();

    // Act
    const targets = await openMap(user);

    // Assert
    const rules = within(screen.getByRole('region', { name: /^Rules \(/ }));
    expect(rules.getByRole('button', { name: 'HTTP:80 priority 10' })).toBeInTheDocument();
    expect(rules.getByText('Return fixed response: 404')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open web-tg' })).toHaveAttribute(
      'href',
      ec2Paths.targetGroup('web-tg'),
    );
    expect(targets.getByText('Healthy')).toBeInTheDocument();
    expect(targets.getByText('Request timed out')).toBeInTheDocument();
  });

  it('should show only what leads to the unhealthy targets', async () => {
    // Arrange
    const user = userEvent.setup();
    const targets = await openMap(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Unhealthy target map (1)' }));

    // Assert
    expect(targets.queryByRole('button', { name: '172.31.0.5:80' })).not.toBeInTheDocument();
    expect(targets.getByRole('button', { name: '172.31.0.6:80' })).toBeInTheDocument();
    const rules = within(screen.getByRole('region', { name: /^Rules \(/ }));
    expect(rules.getByRole('button', { name: 'HTTP:80 priority 10' })).toBeInTheDocument();
    expect(rules.queryByRole('button', { name: 'HTTP:80 default' })).not.toBeInTheDocument();
  });

  it('should highlight the chain of a pressed node', async () => {
    // Arrange
    const user = userEvent.setup();
    const targets = await openMap(user);

    // Act
    await user.click(targets.getByRole('button', { name: '172.31.0.5:80' }));

    // Assert
    const nodeOf = (name: string) => screen.getByRole('button', { name }).closest('li');
    expect(nodeOf('HTTP:80 priority 10')).toHaveAttribute('data-highlighted', 'true');
    expect(nodeOf('172.31.0.6:80')).toHaveAttribute('data-highlighted', 'false');
  });
});
