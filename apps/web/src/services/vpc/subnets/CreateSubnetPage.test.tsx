import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { vpcPaths } from '../vpc-paths';
import { createVpcDetail, ipv4Block, ipv6Block } from '../vpcs/vpc-test-data';
import type { CreateSubnetsResult } from './subnet-types';
import { createSubnet, NETWORK_MOCKS, SUBNETS_API, VPC_ID } from './subnet-test-data';

function cidrInput(position: number): HTMLElement {
  return screen.getByRole('textbox', { name: `Subnet ${position} IPv4 subnet CIDR block` });
}

function setCidr(position: number, value: string): void {
  fireEvent.change(cidrInput(position), { target: { value } });
}

/** Opens the form for the app VPC and waits until its block is known. */
async function renderForApp() {
  renderApp(vpcPaths.createSubnet(VPC_ID));
  await screen.findAllByText('10.0.0.0/16');
}

describe('CreateSubnetPage', () => {
  it('should preselect the default VPC and show its block with the /20 placeholder', async () => {
    // Arrange
    mockApi(NETWORK_MOCKS);

    // Act
    renderApp(vpcPaths.createSubnet());

    // Assert
    expect((await screen.findAllByText('172.31.0.0/16')).length).toBeGreaterThan(0);
    expect(screen.getByText('IPv4 CIDRs')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Subnet 1 of 1' })).toBeInTheDocument();
    expect(cidrInput(1)).toHaveAttribute('placeholder', '172.31.0.0/20');
  });

  it('should refuse blocks outside the VPC and overlapping blocks before any request', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(NETWORK_MOCKS);
    await renderForApp();
    setCidr(1, '10.1.0.0/24');
    await user.click(screen.getByRole('button', { name: 'Add new subnet' }));
    await user.click(screen.getByRole('button', { name: 'Add new subnet' }));
    setCidr(2, '10.0.0.0/24');
    setCidr(3, '10.0.0.128/25');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create subnet' }));

    // Assert
    expect(
      screen.getByText('The subnet CIDR block must be within the VPC CIDR block 10.0.0.0/16.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('This CIDR block overlaps with the CIDR block of subnet 2.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SUBNETS_API)).toHaveLength(0);
  });

  it('should create every subnet in order and open the list filtered to them', async () => {
    // Arrange
    const user = userEvent.setup();
    const result: CreateSubnetsResult = {
      subnets: [
        {
          subnetId: 'subnet-0new1',
          name: 'web',
          cidrBlock: '10.0.0.0/24',
          availabilityZone: 'us-east-1b',
        },
        {
          subnetId: 'subnet-0new2',
          name: null,
          cidrBlock: '10.0.1.0/24',
          availabilityZone: 'us-east-1a',
        },
      ],
      failure: null,
    };
    const fetchMock = mockApi({
      ...NETWORK_MOCKS,
      [`POST ${SUBNETS_API}`]: { status: 201, body: result },
      [SUBNETS_API]: {
        body: {
          subnets: [
            createSubnet({ subnetId: 'subnet-0new1' }),
            createSubnet({ subnetId: 'subnet-0new2' }),
          ],
        },
      },
    });
    await renderForApp();
    await user.type(screen.getByRole('textbox', { name: 'Subnet 1 name' }), 'web');
    await user.click(screen.getByRole('button', { name: /Subnet 1 Availability Zone/ }));
    await user.click(await screen.findByRole('option', { name: 'use1-az2 (us-east-1b)' }));
    setCidr(1, '10.0.0.0/24');
    await user.click(screen.getByRole('button', { name: 'Add new subnet' }));
    setCidr(2, '10.0.1.0/24');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create subnet' }));

    // Assert
    expect(
      await screen.findByText(
        'You have successfully created 2 subnets: subnet-0new1, subnet-0new2',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'subnet-0new1' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SUBNETS_API)).toEqual([
      {
        vpcId: VPC_ID,
        subnets: [
          { name: 'web', availabilityZone: 'us-east-1b', cidrBlock: '10.0.0.0/24', tags: [] },
          { cidrBlock: '10.0.1.0/24', tags: [] },
        ],
      },
    ]);
  });

  it('should keep the failed subnet and the ones after it in the form after a partial failure', async () => {
    // Arrange
    const user = userEvent.setup();
    const result: CreateSubnetsResult = {
      subnets: [
        { subnetId: 'subnet-0new1', name: null, cidrBlock: '10.0.0.0/24', availabilityZone: null },
      ],
      failure: {
        index: 1,
        cidrBlock: '10.0.1.0/24',
        code: 'InvalidSubnet.Conflict',
        // The emulator's message has no final period
        message: "The CIDR '10.0.1.0/24' conflicts with another subnet",
      },
    };
    const retried: CreateSubnetsResult = {
      subnets: [
        { subnetId: 'subnet-0new2', name: null, cidrBlock: '10.0.3.0/24', availabilityZone: null },
        { subnetId: 'subnet-0new3', name: null, cidrBlock: '10.0.2.0/24', availabilityZone: null },
      ],
      failure: null,
    };
    let answer = result;
    mockApi({
      ...NETWORK_MOCKS,
      [`POST ${SUBNETS_API}`]: () => ({ status: 201, body: answer }),
      [SUBNETS_API]: { body: { subnets: [] } },
    });
    await renderForApp();
    setCidr(1, '10.0.0.0/24');
    await user.click(screen.getByRole('button', { name: 'Add new subnet' }));
    setCidr(2, '10.0.1.0/24');
    await user.click(screen.getByRole('button', { name: 'Add new subnet' }));
    setCidr(3, '10.0.2.0/24');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create subnet' }));

    // Assert
    expect(
      await screen.findByText('You have successfully created 1 subnet: subnet-0new1'),
    ).toBeInTheDocument();
    expect(screen.getByText('Failed to create subnet 10.0.1.0/24')).toBeInTheDocument();
    expect(
      screen.getByText(
        "The CIDR '10.0.1.0/24' conflicts with another subnet. The subnets after it were not created.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Subnet 1 of 2' })).toBeInTheDocument();
    expect(cidrInput(1)).toHaveValue('10.0.1.0/24');
    expect(cidrInput(2)).toHaveValue('10.0.2.0/24');

    // The failure goes when the next try works
    answer = retried;
    setCidr(1, '10.0.3.0/24');
    await user.click(screen.getByRole('button', { name: 'Create subnet' }));
    expect(
      await screen.findByText(
        'You have successfully created 2 subnets: subnet-0new2, subnet-0new3',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Failed to create subnet 10.0.1.0/24')).not.toBeInTheDocument();
  });

  it('should show the emulator error when the first subnet fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...NETWORK_MOCKS,
      [`POST ${SUBNETS_API}`]: {
        status: 409,
        body: errorBody(
          'InvalidSubnet.Conflict',
          'The CIDR 10.0.0.0/24 conflicts with another subnet.',
        ),
      },
    });
    await renderForApp();
    setCidr(1, '10.0.0.0/24');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create subnet' }));

    // Assert
    expect(await screen.findByText('Failed to create subnet')).toBeInTheDocument();
    expect(
      screen.getByText('The CIDR 10.0.0.0/24 conflicts with another subnet.'),
    ).toBeInTheDocument();
    expect(cidrInput(1)).toHaveValue('10.0.0.0/24');
  });

  it('should give the subnets the chosen VPC blocks and the next free IPv6 block', async () => {
    // Arrange
    const user = userEvent.setup();
    const vpc = createVpcDetail({
      vpcId: VPC_ID,
      ipv4CidrBlocks: [
        ipv4Block('10.0.0.0/16'),
        ipv4Block('10.1.0.0/16', { associationId: 'vpc-cidr-assoc-02', isPrimary: false }),
      ],
      ipv6CidrBlocks: [ipv6Block('2600:1f00:4:f00::/56')],
    });
    const fetchMock = mockApi({
      ...NETWORK_MOCKS,
      [`/api/vpc/vpcs/${VPC_ID}`]: { body: { vpc } },
      [`${SUBNETS_API}?vpcId=${VPC_ID}`]: {
        body: { subnets: [createSubnet({ ipv6CidrBlock: '2600:1f00:4:f00::/64' })] },
      },
      [`POST ${SUBNETS_API}`]: { status: 201, body: { subnets: [], failure: null } },
    });
    renderApp(vpcPaths.createSubnet(VPC_ID));
    await user.click(await screen.findByRole('button', { name: /Subnet 1 IPv4 VPC CIDR block/ }));
    await user.click(await screen.findByRole('option', { name: '10.1.0.0/16' }));
    setCidr(1, '10.1.0.0/24');

    // Act
    await user.click(screen.getByRole('button', { name: /Subnet 1 IPv6 VPC CIDR block/ }));
    await user.click(await screen.findByRole('option', { name: '2600:1f00:4:f00::/56' }));
    await user.click(screen.getByRole('button', { name: 'Next IPv6 address' }));
    await user.click(screen.getByRole('button', { name: 'Create subnet' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', SUBNETS_API)).toEqual([
        {
          vpcId: VPC_ID,
          subnets: [{ cidrBlock: '10.1.0.0/24', ipv6CidrBlock: '2600:1f00:4:f02::/64', tags: [] }],
        },
      ]),
    );
  });

  it('should remove a subnet section', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(NETWORK_MOCKS);
    await renderForApp();
    await user.click(screen.getByRole('button', { name: 'Add new subnet' }));
    setCidr(2, '10.0.9.0/24');

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove subnet 1' }));

    // Assert
    expect(screen.getByRole('heading', { name: 'Subnet 1 of 1' })).toBeInTheDocument();
    expect(cidrInput(1)).toHaveValue('10.0.9.0/24');
  });

  it('should step the block with the stepper buttons without submitting', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(NETWORK_MOCKS);
    await renderForApp();
    setCidr(1, '10.0.0.0/24');

    // Act
    await user.click(screen.getByRole('button', { name: 'Next address' }));

    // Assert
    expect(cidrInput(1)).toHaveValue('10.0.1.0/24');
    expect(getRequestBodies(fetchMock, 'POST', SUBNETS_API)).toHaveLength(0);
  });
});
