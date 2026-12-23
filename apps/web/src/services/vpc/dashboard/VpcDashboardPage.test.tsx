import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { vpcPaths } from '../vpc-paths';
import type { VpcDashboardResources } from './dashboard-api';

const DASHBOARD_URL = '/api/vpc/dashboard';

const RESOURCES: VpcDashboardResources = {
  vpcs: 2,
  subnets: 5,
  routeTables: 3,
  internetGateways: 1,
  egressOnlyInternetGateways: 11,
  dhcpOptionSets: 13,
  elasticIps: 4,
  natGateways: 8,
  endpoints: 9,
  instanceConnectEndpoints: 10,
  peeringConnections: 12,
  networkAcls: 5,
  securityGroups: 6,
  customerGateways: 13,
  virtualPrivateGateways: 14,
  vpnConnections: 15,
  runningInstances: 7,
};

describe('VpcDashboardPage', () => {
  it('should show each resource card with a count link to its list', async () => {
    // Arrange
    mockApi({ [DASHBOARD_URL]: { body: { resources: RESOURCES } } });

    // Act
    renderApp(vpcPaths.dashboard);

    // Assert
    expect(await screen.findByRole('link', { name: '5 Subnets' })).toHaveAttribute(
      'href',
      '/vpc/subnets',
    );
    expect(screen.getByRole('link', { name: '2 VPCs' })).toHaveAttribute('href', '/vpc/vpcs');
    expect(screen.getByRole('link', { name: '3 Route Tables' })).toHaveAttribute(
      'href',
      '/vpc/route-tables',
    );
    expect(screen.getByRole('link', { name: '1 Internet Gateways' })).toHaveAttribute(
      'href',
      '/vpc/internet-gateways',
    );
    expect(screen.getByRole('link', { name: '11 Egress-only Internet Gateways' })).toHaveAttribute(
      'href',
      '/vpc/egress-only-internet-gateways',
    );
    expect(screen.getByRole('link', { name: '13 DHCP option sets' })).toHaveAttribute(
      'href',
      '/vpc/dhcp-option-sets',
    );
    expect(screen.getByRole('link', { name: '12 VPC Peering Connections' })).toHaveAttribute(
      'href',
      '/vpc/peering-connections',
    );
    expect(screen.getByRole('link', { name: '4 Elastic IPs' })).toHaveAttribute(
      'href',
      '/ec2/elastic-ips',
    );
    expect(screen.getByRole('link', { name: '8 NAT Gateways' })).toHaveAttribute(
      'href',
      '/vpc/nat-gateways',
    );
    expect(screen.getByRole('link', { name: '9 Endpoints' })).toHaveAttribute(
      'href',
      '/vpc/endpoints',
    );
    expect(screen.getByRole('link', { name: '10 Instance Connect Endpoints' })).toBeVisible();
    expect(screen.getByRole('link', { name: '5 Network ACLs' })).toHaveAttribute(
      'href',
      '/vpc/network-acls',
    );
    expect(screen.getByRole('link', { name: '6 Security Groups' })).toHaveAttribute(
      'href',
      '/ec2/security-groups',
    );
    expect(screen.getByRole('link', { name: '15 Site-to-Site VPN Connections' })).toHaveAttribute(
      'href',
      '/vpc/vpn-connections',
    );
    expect(screen.getByRole('link', { name: '7 Running Instances' })).toHaveAttribute(
      'href',
      '/ec2/instances?state=running',
    );
  });

  it('should leave out the cards Playground has no page for', async () => {
    // Arrange
    mockApi({ [DASHBOARD_URL]: { body: { resources: RESOURCES } } });

    // Act
    renderApp(vpcPaths.dashboard);

    // Assert
    expect(await screen.findByRole('heading', { name: 'Resources by Region' })).toBeVisible();
    expect(screen.queryByText('Endpoint Services')).not.toBeInTheDocument();
  });

  it('should open Create VPC from the dashboard button', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [DASHBOARD_URL]: { body: { resources: RESOURCES } } });
    renderApp(vpcPaths.dashboard);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create VPC' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Create VPC', level: 1 })).toBeVisible();
  });

  it('should show the error with Retry when the counts fail', async () => {
    // Arrange
    mockApi({ [DASHBOARD_URL]: { status: 500, body: errorBody('InternalError', 'boom') } });

    // Act
    renderApp(vpcPaths.dashboard);

    // Assert
    expect(await screen.findByText(/boom/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
  });
});
