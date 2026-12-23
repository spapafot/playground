import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { RouteTableSummary } from '../route-tables/route-table-types';
import { vpcPaths } from '../vpc-paths';
import { createSubnet, SUBNET_ID, SUBNETS_API, VPC_ID } from './subnet-test-data';

const SUBNET_API = `${SUBNETS_API}/${SUBNET_ID}`;

function routeTable(overrides: Partial<RouteTableSummary>): RouteTableSummary {
  return {
    routeTableId: 'rtb-0main',
    name: null,
    vpcId: VPC_ID,
    vpcName: 'app-vpc',
    main: false,
    mainAssociationId: null,
    subnetAssociations: [],
    edgeAssociations: [],
    propagatingGatewayIds: [],
    routes: [
      {
        destination: '10.0.0.0/16',
        destinationType: 'ipv4',
        targetId: 'local',
        targetType: 'local',
        state: 'active',
        origin: 'CreateRouteTable',
        propagated: false,
      },
    ],
    ownerId: '000000000000',
    tags: [],
    ...overrides,
  };
}

describe('SubnetDetailPage', () => {
  it('should show the details in the console wording', async () => {
    // Arrange
    mockApi({
      [SUBNET_API]: { body: { subnet: createSubnet({ hostnameType: 'resource-name' }) } },
    });

    // Act
    renderApp(vpcPaths.subnet(SUBNET_ID));

    // Assert
    expect(await screen.findByText('use1-az1 (us-east-1a)')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: SUBNET_ID })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'vpc-0app | app-vpc' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'rtb-0public | public' })).toBeInTheDocument();
    expect(screen.getByText('Resource name')).toBeInTheDocument();
    expect(screen.getByText('acl-0app')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Tags' })).toBeInTheDocument();
  });

  it('should show the not found state for a missing subnet', async () => {
    // Arrange
    mockApi({
      [SUBNET_API]: { status: 404, body: errorBody('InvalidSubnetID.NotFound', 'does not exist') },
    });

    // Act
    renderApp(vpcPaths.subnet(SUBNET_ID));

    // Assert
    expect(await screen.findByText('Subnet not found')).toBeInTheDocument();
  });

  it('should open Edit subnet settings from the Actions menu', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [SUBNET_API]: { body: { subnet: createSubnet() } } });
    renderApp(vpcPaths.subnet(SUBNET_ID));
    await screen.findByText('use1-az1 (us-east-1a)');

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit subnet settings' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit subnet settings' }),
    ).toBeInTheDocument();
  });
});

describe('EditSubnetSettingsPage', () => {
  it('should send only the settings that changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [SUBNET_API]: { body: { subnet: createSubnet() } },
      [`PATCH ${SUBNET_API}/settings`]: { status: 204 },
    });
    renderApp(vpcPaths.editSubnetSettings(SUBNET_ID));
    await user.click(
      await screen.findByRole('checkbox', { name: 'Enable auto-assign public IPv4 address' }),
    );
    await user.click(screen.getByRole('radio', { name: 'Resource name' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`You have successfully modified the settings for ${SUBNET_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', `${SUBNET_API}/settings`)).toEqual([
      { mapPublicIpOnLaunch: true, hostnameType: 'resource-name' },
    ]);
  });

  it('should leave out the IPv6 settings of a subnet without IPv6', async () => {
    // Arrange
    mockApi({ [SUBNET_API]: { body: { subnet: createSubnet() } } });

    // Act
    renderApp(vpcPaths.editSubnetSettings(SUBNET_ID));

    // Assert
    expect(
      await screen.findByRole('checkbox', { name: 'Enable resource name DNS A record on launch' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/AAAA/)).not.toBeInTheDocument();
    expect(screen.queryByText(/DNS64/)).not.toBeInTheDocument();
  });

  it('should save the IPv6 settings of a subnet with an IPv6 block', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [SUBNET_API]: { body: { subnet: createSubnet({ ipv6CidrBlock: '2600:1f00:4:f01::/64' }) } },
      [`PATCH ${SUBNET_API}/settings`]: { status: 204 },
    });
    renderApp(vpcPaths.editSubnetSettings(SUBNET_ID));
    await user.click(
      await screen.findByRole('checkbox', { name: 'Enable auto-assign IPv6 address' }),
    );
    await user.click(screen.getByRole('checkbox', { name: 'Enable DNS64' }));
    await user.click(
      screen.getByRole('checkbox', { name: 'Enable resource name DNS AAAA record on launch' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`You have successfully modified the settings for ${SUBNET_ID}.`);
    expect(getRequestBodies(fetchMock, 'PATCH', `${SUBNET_API}/settings`)).toEqual([
      {
        assignIpv6AddressOnCreation: true,
        enableDns64: true,
        enableResourceNameDnsAAAARecord: true,
      },
    ]);
  });

  it('should still offer an IPv6 setting that stayed on after the block was removed', async () => {
    // Arrange
    mockApi({
      [SUBNET_API]: { body: { subnet: createSubnet({ assignIpv6AddressOnCreation: true }) } },
    });

    // Act
    renderApp(vpcPaths.editSubnetSettings(SUBNET_ID));

    // Assert
    expect(
      await screen.findByRole('checkbox', { name: 'Enable auto-assign IPv6 address' }),
    ).toBeChecked();
  });

  it('should go back without a request when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ [SUBNET_API]: { body: { subnet: createSubnet() } } });
    renderApp(vpcPaths.editSubnetSettings(SUBNET_ID));
    await screen.findByRole('checkbox', { name: 'Enable auto-assign public IPv4 address' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: SUBNET_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', `${SUBNET_API}/settings`)).toHaveLength(0);
  });
});

describe('EditSubnetRouteTablePage', () => {
  it("should show the chosen table's routes and save the new association", async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [SUBNET_API]: {
        body: { subnet: createSubnet({ routeTableId: 'rtb-0main', routeTableExplicit: false }) },
      },
      [`/api/vpc/route-tables?vpcId=${VPC_ID}`]: {
        body: {
          routeTables: [
            routeTable({ main: true }),
            routeTable({
              routeTableId: 'rtb-0public',
              name: 'public',
              routes: [
                {
                  destination: '0.0.0.0/0',
                  destinationType: 'ipv4',
                  targetId: 'igw-0a',
                  targetType: 'internet-gateway',
                  state: 'active',
                  origin: 'CreateRoute',
                  propagated: false,
                },
              ],
            }),
          ],
        },
      },
      [`PUT ${SUBNET_API}/route-table`]: { status: 204 },
    });
    renderApp(vpcPaths.editSubnetRouteTable(SUBNET_ID));
    expect(await screen.findByText('Routes (1)')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /Route table ID/ }));
    await user.click(await screen.findByRole('option', { name: /rtb-0public \| public/ }));
    const routes = await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(within(routes).getByRole('link', { name: 'igw-0a' })).toBeInTheDocument();
    expect(
      await screen.findByText(
        `You have successfully changed the route table association of ${SUBNET_ID} to rtb-0public.`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${SUBNET_API}/route-table`)).toEqual([
      { routeTableId: 'rtb-0public' },
    ]);
  });
});
