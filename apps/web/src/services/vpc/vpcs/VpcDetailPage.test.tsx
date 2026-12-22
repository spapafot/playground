import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { vpcPaths } from '../vpc-paths';
import { createResourceMap, createVpcDetail, VPC_ID, vpcApi } from './vpc-test-data';

function mockVpc(overrides: Parameters<typeof createVpcDetail>[0] = {}) {
  return mockApi({
    [vpcApi(VPC_ID)]: { body: { vpc: createVpcDetail(overrides) } },
    [vpcApi(VPC_ID, '/resource-map')]: { body: { resourceMap: createResourceMap() } },
  });
}

/** The value next to a key-value label. */
function valueOf(label: string): HTMLElement {
  const value = screen.getByText(label).closest('dt')?.nextElementSibling;
  if (!(value instanceof HTMLElement)) throw new Error(`No value for ${label}`);
  return value;
}

describe('VpcDetailPage', () => {
  it('should show the Details container with the captured fields', async () => {
    // Arrange
    mockVpc({
      dnsHostnames: true,
      networkAddressUsageMetrics: false,
      ipv6CidrBlocks: [
        { cidrBlock: '2600:1f00:1:7100::/56', networkBorderGroup: 'us-east-1', pool: 'Amazon' },
      ],
      encryptionControl: { id: 'vec-0aaa', mode: 'monitor', state: 'available' },
    });

    // Act
    renderApp(vpcPaths.vpc(VPC_ID));

    // Assert
    expect(await screen.findByText('DNS hostnames')).toBeInTheDocument();
    expect(within(valueOf('DNS hostnames')).getByText('Enabled')).toBeInTheDocument();
    expect(
      within(valueOf('Network Address Usage metrics')).getByText('Disabled'),
    ).toBeInTheDocument();
    expect(
      within(valueOf('IPv6 CIDR (Network border group)')).getByText(
        '2600:1f00:1:7100::/56 (us-east-1)',
      ),
    ).toBeInTheDocument();
    expect(within(valueOf('IPv6 pool')).getByText('Amazon')).toBeInTheDocument();
    expect(within(valueOf('Encryption control mode')).getByText('Monitor')).toBeInTheDocument();
    expect(within(valueOf('Tenancy')).getByText('default')).toBeInTheDocument();
    expect(within(valueOf('Main route table')).getByRole('link')).toHaveAttribute(
      'href',
      '/vpc/route-tables/rtb-0main',
    );
    expect(screen.queryByText('Route 53 Resolver DNS Firewall rule groups')).toBeNull();
  });

  it('should open on the resource map with its nodes and links', async () => {
    // Arrange
    mockVpc();

    // Act
    renderApp(vpcPaths.vpc(VPC_ID));

    // Assert
    expect(await screen.findByRole('heading', { level: 2, name: /Resource map/ })).toBeVisible();
    expect(await screen.findByRole('button', { name: /lc-vpc-a-public/ })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 4, name: 'Network Connections (2)' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open subnet-0pub' })).toHaveAttribute(
      'href',
      '/vpc/subnets/subnet-0pub',
    );
    expect(screen.getByRole('link', { name: 'Open igw-0aaa' })).toHaveAttribute(
      'href',
      '/vpc/internet-gateways/igw-0aaa',
    );
    expect(screen.getByRole('link', { name: 'Open nat-0aaa' })).toHaveAttribute(
      'href',
      '/vpc/nat-gateways/nat-0aaa',
    );
  });

  it('should show the detail lines with "Show all details"', async () => {
    // Arrange
    const user = userEvent.setup();
    mockVpc();
    renderApp(vpcPaths.vpc(VPC_ID));
    await screen.findByRole('button', { name: /lc-vpc-a-public/ });

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Show all details' }));

    // Assert
    expect(screen.getByText('10.200.0.0/20')).toBeInTheDocument();
    expect(screen.getByText('2 routes')).toBeInTheDocument();
    expect(screen.getByText('NAT gateway')).toBeInTheDocument();
  });

  it('should open the Tags tab from ?tab=tags', async () => {
    // Arrange
    mockVpc({ tags: [{ key: 'team', value: 'web' }] });

    // Act
    renderApp(vpcPaths.vpc(VPC_ID, 'tags'));

    // Assert
    expect(await screen.findByRole('tab', { name: 'Tags' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('team')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage tags' })).toBeInTheDocument();
  });

  it('should leave Create VPC out of the Actions menu', async () => {
    // Arrange
    const user = userEvent.setup();
    mockVpc();
    renderApp(vpcPaths.vpc(VPC_ID));
    await screen.findByRole('heading', { level: 2, name: /Details/ });

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.queryByRole('menuitem', { name: 'Create VPC' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Edit VPC settings' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Manage tags' })).toBeInTheDocument();
  });

  it('should say the VPC was not found for a 404', async () => {
    // Arrange
    mockApi({
      [vpcApi(VPC_ID)]: {
        status: 404,
        body: errorBody('InvalidVpcID.NotFound', `The vpc ID '${VPC_ID}' does not exist`),
      },
    });

    // Act
    renderApp(vpcPaths.vpc(VPC_ID));

    // Assert
    expect(await screen.findByText('VPC not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Your VPCs' })).toBeInTheDocument();
  });

  it('should say the VPC was not found for an ID that is not a VPC ID', async () => {
    // Arrange
    mockApi({
      [vpcApi('garbage')]: {
        status: 400,
        body: errorBody('VALIDATION_ERROR', 'vpcId: Expected an ID such as vpc-0123abcd'),
      },
    });

    // Act
    renderApp(vpcPaths.vpc('garbage'));

    // Assert
    expect(await screen.findByText('VPC not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });
});
