import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { vpcPaths } from '../vpc-paths';
import { createVpcDetail, ipv6Block } from '../vpcs/vpc-test-data';
import { reservationCidrError } from './cidr-reservations';
import { createSubnet, SUBNET_ID, VPC_ID } from './subnet-test-data';
import type { CidrReservation } from './subnet-types';

const SUBNET_API = `/api/vpc/subnets/${SUBNET_ID}`;
const VPC_IPV6 = '2600:1f00:4:f00::/56';
const SUBNET_IPV6 = '2600:1f00:4:f01::/64';

function reservation(overrides: Partial<CidrReservation> = {}): CidrReservation {
  return {
    reservationId: 'scr-01',
    subnetId: SUBNET_ID,
    ipVersion: 'ipv4',
    cidrBlock: '10.0.1.16/28',
    reservationType: 'prefix',
    description: 'pods',
    ...overrides,
  };
}

describe('Edit IPv6 CIDRs of a subnet', () => {
  it('should suggest a free block and add it', async () => {
    // Arrange
    const user = userEvent.setup();
    let ipv6CidrBlock: string | null = null;
    const subnet = () =>
      createSubnet({ ipv6CidrBlock, ipv6CidrAssociationId: ipv6CidrBlock && 'subnet-cidr-1' });
    const fetchMock = mockApi({
      [SUBNET_API]: () => ({ body: { subnet: subnet() } }),
      [`/api/vpc/vpcs/${VPC_ID}`]: {
        body: { vpc: createVpcDetail({ ipv6CidrBlocks: [ipv6Block(VPC_IPV6)] }) },
      },
      [`/api/vpc/subnets?vpcId=${VPC_ID}`]: {
        body: {
          subnets: [
            createSubnet({ subnetId: 'subnet-0other', ipv6CidrBlock: '2600:1f00:4:f00::/64' }),
          ],
        },
      },
      [`POST ${SUBNET_API}/ipv6-cidr-blocks`]: () => {
        ipv6CidrBlock = SUBNET_IPV6;
        return {
          status: 201,
          body: { ipv6CidrBlock: { associationId: 'subnet-cidr-1', cidrBlock: SUBNET_IPV6 } },
        };
      },
    });
    renderApp(vpcPaths.editSubnetIpv6Cidrs(SUBNET_ID));
    const addButton = await screen.findByRole('button', { name: 'Add IPv6 CIDR' });
    await waitFor(() => expect(addButton).toBeEnabled());

    // Act and assert
    await user.click(addButton);
    expect(screen.getByRole('textbox', { name: 'IPv6 subnet CIDR block' })).toHaveValue(
      SUBNET_IPV6,
    );
    await user.click(screen.getByRole('button', { name: 'Previous IPv6 address' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Another subnet uses this CIDR block.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next IPv6 address' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/f01::\/64 was added/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${SUBNET_API}/ipv6-cidr-blocks`)).toEqual([
      { cidrBlock: SUBNET_IPV6 },
    ]);
    expect(await screen.findByRole('button', { name: `Remove ${SUBNET_IPV6}` })).toBeEnabled();
  });

  it('should point to Edit CIDRs when the VPC has no IPv6 block', async () => {
    // Arrange
    mockApi({
      [SUBNET_API]: { body: { subnet: createSubnet() } },
      [`/api/vpc/vpcs/${VPC_ID}`]: { body: { vpc: createVpcDetail() } },
      [`/api/vpc/subnets?vpcId=${VPC_ID}`]: { body: { subnets: [] } },
    });

    // Act
    renderApp(vpcPaths.editSubnetIpv6Cidrs(SUBNET_ID));

    // Assert
    expect(await screen.findByRole('link', { name: 'Edit CIDRs' })).toHaveAttribute(
      'href',
      vpcPaths.editVpcCidrs(VPC_ID),
    );
    expect(screen.getByRole('button', { name: 'Add IPv6 CIDR' })).toBeDisabled();
  });
});

describe('CIDR reservations of a subnet', () => {
  it('should create and remove a reservation', async () => {
    // Arrange
    const user = userEvent.setup();
    let reservations: CidrReservation[] = [];
    const fetchMock = mockApi({
      [SUBNET_API]: { body: { subnet: createSubnet() } },
      [`${SUBNET_API}/cidr-reservations`]: () => ({ body: { cidrReservations: reservations } }),
      [`POST ${SUBNET_API}/cidr-reservations`]: () => {
        reservations = [reservation()];
        return { status: 201, body: { cidrReservation: reservation() } };
      },
      [`DELETE ${SUBNET_API}/cidr-reservations/scr-01`]: () => {
        reservations = [];
        return { status: 204 };
      },
    });
    renderApp(vpcPaths.editCidrReservations(SUBNET_ID));
    await user.click(await screen.findByRole('button', { name: 'Add IPv4 CIDR reservation' }));

    // Act and assert
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter an IPv4 CIDR block such as 10.0.0.16/28.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'CIDR block' }), '10.0.1.16/28');
    await user.type(screen.getByRole('textbox', { name: 'Description - optional' }), 'pods');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/10\.0\.1\.16\/28 was created/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${SUBNET_API}/cidr-reservations`)).toEqual([
      { reservationType: 'prefix', cidrBlock: '10.0.1.16/28', description: 'pods' },
    ]);
    await user.click(await screen.findByRole('button', { name: 'Remove 10.0.1.16/28' }));
    expect(await screen.findByText(/10\.0\.1\.16\/28 was removed/)).toBeInTheDocument();
    expect(await screen.findByText('No IPv4 CIDR reservations')).toBeInTheDocument();
  });

  it('should show the reservations on their tab', async () => {
    // Arrange
    mockApi({
      [SUBNET_API]: { body: { subnet: createSubnet() } },
      [`${SUBNET_API}/cidr-reservations`]: {
        body: {
          cidrReservations: [
            reservation(),
            reservation({
              reservationId: 'scr-06',
              ipVersion: 'ipv6',
              cidrBlock: '2600:1f00:4:f01:1::/80',
              reservationType: 'explicit',
              description: null,
            }),
          ],
        },
      },
    });

    // Act
    renderApp(vpcPaths.subnet(SUBNET_ID, 'cidr-reservations'));

    // Assert
    expect(
      await screen.findByRole('row', { name: /10\.0\.1\.16\/28 scr-01 Prefix pods/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('row', { name: /2600:1f00:4:f01:1::\/80 scr-06 Explicit -/ }),
    ).toBeInTheDocument();
  });

  it.each([
    ['ipv4', '10.0.1.16', /Enter an IPv4 CIDR block/],
    ['ipv4', '10.0.2.0/28', /must be within the subnet CIDR block 10\.0\.1\.0\/24/],
    ['ipv4', '10.0.1.24/29', /overlaps the reservation 10\.0\.1\.16\/28/],
    ['ipv6', '10.0.1.0/28', /Enter an IPv6 CIDR block/],
    ['ipv6', '2001:db8::/80', /must be within the subnet CIDR block 2600/],
    ['ipv6', '2600:1f00:4:f01:1::/96', /overlaps the reservation 2600/],
  ] as const)('should explain what is wrong with the %s block %s', (ipVersion, text, message) => {
    // Arrange
    const existing = reservation(
      ipVersion === 'ipv6' ? { ipVersion, cidrBlock: '2600:1f00:4:f01:1::/80' } : {},
    );
    const subnetCidr = ipVersion === 'ipv4' ? '10.0.1.0/24' : SUBNET_IPV6;

    // Act and assert
    expect(reservationCidrError(ipVersion, text, subnetCidr, [existing])).toMatch(message);
  });
});
