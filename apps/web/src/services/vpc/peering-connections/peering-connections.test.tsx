import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import { NETWORK_MOCKS, VPC_ID } from '../subnets/subnet-test-data';
import { createVpcDetail } from '../vpcs/vpc-test-data';
import type { PeeredVpc, PeeringConnectionSummary } from './peering-connections-api';

const PEERINGS_API = '/api/vpc/peering-connections';
const PEERING_ID = 'pcx-0aaa';
const PEERING_API = `${PEERINGS_API}/${PEERING_ID}`;
const LIST_PATH = '/vpc/peering-connections';
const DATA_VPC_ID = 'vpc-0data';

function peeredVpc(overrides: Partial<PeeredVpc> = {}): PeeredVpc {
  return {
    vpcId: VPC_ID,
    ownerId: '000000000000',
    region: 'us-east-1',
    cidrBlocks: ['10.0.0.0/16'],
    ipv6CidrBlocks: [],
    allowsRemoteDnsResolution: false,
    ...overrides,
  };
}

function peering(overrides: Partial<PeeringConnectionSummary> = {}): PeeringConnectionSummary {
  return {
    peeringConnectionId: PEERING_ID,
    name: 'app-to-data',
    status: 'pending-acceptance',
    statusMessage: 'Pending Acceptance by 000000000000',
    requester: peeredVpc(),
    accepter: peeredVpc({ vpcId: DATA_VPC_ID, cidrBlocks: ['10.1.0.0/16'] }),
    expiresAt: '2026-12-29T10:00:00.000Z',
    tags: [],
    ...overrides,
  };
}

async function openAction(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('radio', { name: `Select ${PEERING_ID}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('menuitem', { name }));
  return screen.findByRole('dialog');
}

describe('Peering connections list', () => {
  it('should accept a pending request and show the connection as active', async () => {
    // Arrange
    const user = userEvent.setup();
    let status = 'pending-acceptance';
    mockApi({
      [PEERINGS_API]: () => ({ body: { peeringConnections: [peering({ status })] } }),
      [`POST ${PEERING_API}/accept`]: () => {
        status = 'active';
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);
    const dialog = await openAction(user, 'Accept request');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Accept request' }));

    // Assert
    expect(
      await screen.findByText(new RegExp(`Peering connection ${PEERING_ID} is active`)),
    ).toBeInTheDocument();
    expect(await screen.findByText('Active')).toBeInTheDocument();
  });

  it('should offer no delete for a rejected connection', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [PEERINGS_API]: { body: { peeringConnections: [peering({ status: 'rejected' })] } },
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${PEERING_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    for (const name of [/Accept request/, /Reject request/, /Delete peering connection/]) {
      expect(screen.getByRole('menuitem', { name })).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('should delete the connection with its routes when asked and keep the message', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [PEERINGS_API]: () => ({
        body: { peeringConnections: isDeleted ? [] : [peering({ status: 'active' })] },
      }),
      [`DELETE ${PEERING_API}?deleteRoutes=true`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);
    const dialog = await openAction(user, 'Delete peering connection');

    // Act
    await user.click(
      within(dialog).getByRole('checkbox', { name: /^Delete related route table entries/ }),
    );
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Peering connection ${PEERING_ID} was deleted.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No peering connections')).toBeInTheDocument();
  });
});

describe('Create peering connection', () => {
  const VPC_OPTIONS = {
    '/api/ec2/network/vpcs': {
      body: {
        vpcs: [
          { vpcId: VPC_ID, name: 'app', cidrBlock: '10.0.0.0/16', isDefault: false },
          { vpcId: DATA_VPC_ID, name: 'data', cidrBlock: '10.1.0.0/16', isDefault: false },
          { vpcId: 'vpc-0same', name: 'same', cidrBlock: '10.0.4.0/24', isDefault: false },
        ],
      },
    },
  };

  it('should refuse overlapping VPCs, then send both VPCs', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NETWORK_MOCKS,
      ...VPC_OPTIONS,
      [`POST ${PEERINGS_API}`]: { status: 201, body: { peeringConnection: peering() } },
      [PEERING_API]: { body: { peeringConnection: peering() } },
    });
    renderApp(`${LIST_PATH}/create?vpcId=${VPC_ID}`);
    const createButton = await screen.findByRole('button', { name: 'Create peering connection' });
    const chooseAccepter = async (vpcId: string) => {
      await user.click(screen.getByRole('button', { name: /^VPC ID \(Accepter\)/ }));
      await user.click(await screen.findByRole('option', { name: new RegExp(vpcId) }));
      await user.click(createButton);
    };

    // Act
    await chooseAccepter('vpc-0same');
    expect(await screen.findByText(/The CIDR blocks of the VPCs overlap/)).toBeInTheDocument();
    await chooseAccepter(DATA_VPC_ID);

    // Assert
    expect(await screen.findByText('Pending acceptance', { selector: 'span' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', PEERINGS_API)).toEqual([
      { requesterVpcId: VPC_ID, accepterVpcId: DATA_VPC_ID, tags: [] },
    ]);
  });
});

describe('Peering connection details', () => {
  it('should list the route tables that use the connection', async () => {
    // Arrange
    mockApi({
      [PEERING_API]: { body: { peeringConnection: peering({ status: 'active' }) } },
      [`${PEERING_API}/route-tables`]: {
        body: {
          routeTables: [
            { routeTableId: 'rtb-0a', name: 'app', vpcId: VPC_ID, destinations: ['10.1.0.0/16'] },
          ],
        },
      },
    });

    // Act
    renderApp(`${LIST_PATH}/${PEERING_ID}?tab=route-tables`);

    // Assert
    expect(await screen.findByRole('link', { name: 'rtb-0a' })).toHaveAttribute(
      'href',
      '/vpc/route-tables/rtb-0a',
    );
  });

  it('should block DNS resolution while a VPC has DNS hostnames off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [PEERING_API]: { body: { peeringConnection: peering({ status: 'active' }) } },
      [`/api/vpc/vpcs/${VPC_ID}`]: { body: { vpc: createVpcDetail({ dnsHostnames: true }) } },
      [`/api/vpc/vpcs/${DATA_VPC_ID}`]: {
        body: { vpc: createVpcDetail({ vpcId: DATA_VPC_ID, dnsHostnames: false }) },
      },
    });
    renderApp(`${LIST_PATH}/${PEERING_ID}/edit-dns-settings`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: /^Requester DNS resolution/ }));
    await waitFor(() =>
      expect(screen.getByText(/Turn on DNS hostnames in the settings of/)).toHaveTextContent(
        DATA_VPC_ID,
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(getRequestBodies(fetchMock, 'PATCH', `${PEERING_API}/dns-settings`)).toEqual([]);
  });

  it('should show no form for a deleted connection that is still listed', async () => {
    // Arrange
    mockApi({
      [PEERING_API]: {
        body: { peeringConnection: peering({ status: 'deleted' }) },
      },
    });

    // Act
    renderApp(`${LIST_PATH}/${PEERING_ID}/edit-dns-settings`);

    // Assert
    expect(
      await screen.findByText(`The peering connection ${PEERING_ID} is deleted.`),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('should save the DNS setting of the side that changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [PEERING_API]: { body: { peeringConnection: peering({ status: 'active' }) } },
      [`/api/vpc/vpcs/${VPC_ID}`]: { body: { vpc: createVpcDetail({ dnsHostnames: true }) } },
      [`/api/vpc/vpcs/${DATA_VPC_ID}`]: {
        body: { vpc: createVpcDetail({ vpcId: DATA_VPC_ID, dnsHostnames: true }) },
      },
      [`PATCH ${PEERING_API}/dns-settings`]: { status: 204 },
    });
    renderApp(`${LIST_PATH}/${PEERING_ID}/edit-dns-settings`);

    // Act
    await user.click(await screen.findByRole('checkbox', { name: /^Accepter DNS resolution/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`The DNS settings of peering connection ${PEERING_ID} were updated.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', `${PEERING_API}/dns-settings`)).toEqual([
      { accepter: true },
    ]);
  });
});
