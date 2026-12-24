import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { NatGatewayAddress, NatGatewaySummary } from './nat-gateways-api';

const NAT_GATEWAYS_API = '/api/vpc/nat-gateways';
const NAT_ID = 'nat-0aaa';
const ELASTIC_IPS_API = '/api/ec2/elastic-ips';
const SUBNETS_API = '/api/ec2/network/subnets';

function address(overrides: Partial<NatGatewayAddress> = {}): NatGatewayAddress {
  return {
    isPrimary: true,
    allocationId: 'eipalloc-0aaa',
    associationId: 'eipassoc-0aaa',
    publicIp: '203.0.113.1',
    privateIp: '10.0.1.10',
    networkInterfaceId: 'eni-0aaa',
    status: 'succeeded',
    failureMessage: null,
    ...overrides,
  };
}

const SECONDARY = address({
  isPrimary: false,
  allocationId: 'eipalloc-0bbb',
  associationId: 'eipassoc-0bbb',
  publicIp: '203.0.113.2',
  privateIp: '10.0.1.11',
});

function natGateway(overrides: Partial<NatGatewaySummary> = {}): NatGatewaySummary {
  return {
    natGatewayId: NAT_ID,
    name: 'egress',
    connectivityType: 'public',
    state: 'available',
    failureMessage: null,
    vpcId: 'vpc-0aaa',
    subnetId: 'subnet-0aaa',
    createdAt: '2026-12-22T10:00:00.000Z',
    deletedAt: null,
    addresses: [address()],
    tags: [{ key: 'Name', value: 'egress' }],
    ...overrides,
  };
}

const LOOKUPS = {
  [SUBNETS_API]: {
    body: {
      subnets: [
        {
          subnetId: 'subnet-0aaa',
          name: 'public-a',
          vpcId: 'vpc-0aaa',
          availabilityZone: 'us-east-1a',
          availabilityZoneId: 'use1-az1',
          cidrBlock: '10.0.1.0/24',
          availableIpAddressCount: 251,
          defaultForAz: false,
          mapPublicIpOnLaunch: false,
          state: 'available',
        },
      ],
    },
  },
  [ELASTIC_IPS_API]: {
    body: {
      addresses: [
        { allocationId: 'eipalloc-0free', publicIp: '203.0.113.9', associationId: null, tags: [] },
        { allocationId: 'eipalloc-0used', publicIp: '203.0.113.8', associationId: 'eipassoc-0x' },
      ],
    },
  },
};

async function chooseOption(
  user: ReturnType<typeof userEvent.setup>,
  label: RegExp,
  option: RegExp,
) {
  await user.click(await screen.findByRole('button', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('NAT gateways list', () => {
  it('should show the gateways and disable the actions of a deleted one', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [NAT_GATEWAYS_API]: {
        body: {
          natGateways: [
            natGateway(),
            natGateway({ natGatewayId: 'nat-0old', name: null, state: 'deleted', addresses: [] }),
          ],
        },
      },
    });

    // Act
    renderApp('/vpc/nat-gateways');

    // Assert
    const link = await screen.findByRole('link', { name: NAT_ID });
    expect(link).toHaveAttribute('href', `/vpc/nat-gateways/${NAT_ID}`);
    const row = within(link.closest('tr') as HTMLElement);
    expect(row.getByText('Public')).toBeInTheDocument();
    expect(row.getByText('203.0.113.1')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: 'Select nat-0old' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: /Delete NAT gateway/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should delete a gateway after the typed confirmation when the list drops it', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [NAT_GATEWAYS_API]: () => ({ body: { natGateways: isDeleted ? [] : [natGateway()] } }),
      [`DELETE ${NAT_GATEWAYS_API}/${NAT_ID}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/vpc/nat-gateways');
    await user.click(await screen.findByRole('radio', { name: `Select ${NAT_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete NAT gateway' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Its Elastic IP addresses stay allocated');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`NAT gateway ${NAT_ID} was deleted.`)).toBeInTheDocument();
    expect(await screen.findByText('No NAT gateways')).toBeInTheDocument();
  });
});

describe('Create NAT gateway', () => {
  it('should ask for the subnet and the Elastic IP before it sends anything', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(LOOKUPS);
    renderApp('/vpc/nat-gateways/create');

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create NAT gateway' }));

    // Assert
    expect(await screen.findByText('Select a subnet.')).toBeInTheDocument();
    expect(screen.getByText('Select an Elastic IP or allocate one.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', NAT_GATEWAYS_API)).toEqual([]);
  });

  it('should create a public gateway with a newly allocated Elastic IP', async () => {
    // Arrange
    const user = userEvent.setup();
    let isAllocated = false;
    const newAddress = {
      allocationId: 'eipalloc-0new',
      publicIp: '203.0.113.7',
      associationId: null,
    };
    const fetchMock = mockApi({
      ...LOOKUPS,
      [ELASTIC_IPS_API]: () => ({ body: { addresses: isAllocated ? [newAddress] : [] } }),
      [`POST ${ELASTIC_IPS_API}`]: () => {
        isAllocated = true;
        return { status: 201, body: { address: newAddress } };
      },
      [`POST ${NAT_GATEWAYS_API}`]: { status: 201, body: { natGateway: natGateway() } },
      [`${NAT_GATEWAYS_API}/${NAT_ID}`]: { body: { natGateway: natGateway() } },
    });
    renderApp('/vpc/nat-gateways/create');
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'egress');
    await chooseOption(user, /^Subnet/, /subnet-0aaa/);

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Allocate Elastic IP' })[0]!);
    expect(await screen.findByText(/203.0.113.7 \(eipalloc-0new\) allocated/)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Elastic IP allocation ID/ })).toHaveTextContent(
        'eipalloc-0new',
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Create NAT gateway' }));

    // Assert
    expect(await screen.findByText(`NAT gateway ${NAT_ID} was created.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', NAT_GATEWAYS_API)).toEqual([
      {
        name: 'egress',
        subnetId: 'subnet-0aaa',
        connectivityType: 'public',
        allocationId: 'eipalloc-0new',
        tags: [],
      },
    ]);
  });

  it('should check the address of a private gateway against the subnet', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOOKUPS,
      [`POST ${NAT_GATEWAYS_API}`]: {
        status: 400,
        body: errorBody('InvalidIPAddress.InUse', 'The address is in use.'),
      },
    });
    renderApp('/vpc/nat-gateways/create');
    await chooseOption(user, /^Subnet/, /subnet-0aaa/);
    await user.click(screen.getByRole('radio', { name: 'Private' }));
    const field = screen.getByRole('textbox', { name: 'Primary private IPv4 address' });
    await user.type(field, '10.0.2.10');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create NAT gateway' }));

    // Assert
    expect(
      await screen.findByText(/Enter a free IPv4 address in the subnet's range 10.0.1.0\/24/),
    ).toBeInTheDocument();

    // Act
    await user.clear(field);
    await user.type(field, '10.0.1.20');
    await user.click(screen.getByRole('button', { name: 'Create NAT gateway' }));

    // Assert
    expect(await screen.findByText('The address is in use.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', NAT_GATEWAYS_API)).toEqual([
      {
        subnetId: 'subnet-0aaa',
        connectivityType: 'private',
        privateIpAddress: '10.0.1.20',
        tags: [],
      },
    ]);
  });
});

describe('NAT gateway details', () => {
  it('should show the details and the secondary addresses', async () => {
    // Arrange
    mockApi({
      [`${NAT_GATEWAYS_API}/${NAT_ID}`]: {
        body: { natGateway: natGateway({ addresses: [address(), SECONDARY] }) },
      },
    });

    // Act
    renderApp(`/vpc/nat-gateways/${NAT_ID}`);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: NAT_ID })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: '203.0.113.1' })).toHaveAttribute(
      'href',
      '/ec2/elastic-ips/eipalloc-0aaa',
    );
    const table = screen.getByRole('table');
    expect(within(table).getByText('10.0.1.11')).toBeInTheDocument();
    expect(within(table).getByText('Succeeded')).toBeInTheDocument();
  });

  it('should read every metric of the gateway on the Monitoring tab', async () => {
    // Arrange
    const fetchMock = mockApi({
      [`${NAT_GATEWAYS_API}/${NAT_ID}`]: { body: { natGateway: natGateway() } },
      'POST /api/cloudwatch/metric-data': { body: { results: [] } },
    });

    // Act
    renderApp(`/vpc/nat-gateways/${NAT_ID}?tab=monitoring`);

    // Assert
    expect(await screen.findByRole('region', { name: 'Bytes out to destination' })).toBeVisible();
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', '/api/cloudwatch/metric-data')).toHaveLength(1),
    );
    const [body] = getRequestBodies(fetchMock, 'POST', '/api/cloudwatch/metric-data') as {
      queries: { metricName: string; dimensions: unknown }[];
    }[];
    expect(body?.queries).toHaveLength(14);
    expect(body?.queries[0]).toMatchObject({
      metricName: 'ActiveConnectionCount',
      dimensions: [{ name: 'NatGatewayId', value: NAT_ID }],
      stat: 'Maximum',
    });
  });

  it('should say so when the gateway does not exist', async () => {
    // Arrange
    mockApi({
      [`${NAT_GATEWAYS_API}/${NAT_ID}`]: {
        status: 404,
        body: errorBody('NatGatewayNotFound', 'The NAT gateway does not exist'),
      },
    });

    // Act
    renderApp(`/vpc/nat-gateways/${NAT_ID}`);

    // Assert
    expect(await screen.findByText('NAT gateway not found')).toBeInTheDocument();
  });
});

describe('Edit secondary IP address associations', () => {
  const PAGE = `/vpc/nat-gateways/${NAT_ID}/edit-secondary-addresses`;

  it('should remove an address with a drain duration and block adding meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOOKUPS,
      [`${NAT_GATEWAYS_API}/${NAT_ID}`]: {
        body: { natGateway: natGateway({ addresses: [address(), SECONDARY] }) },
      },
      [`POST ${NAT_GATEWAYS_API}/${NAT_ID}/secondary-addresses/removal`]: { status: 204 },
    });
    renderApp(PAGE);
    expect(await screen.findByText(/has 2 addresses, which is the most/)).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove 203.0.113.2' }));
    expect(screen.getByText(/Save the removal first/)).toBeInTheDocument();
    const drain = screen.getByRole('textbox', { name: 'Maximum drain duration' });
    await user.type(drain, '0');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByText(/whole number of seconds from 1 to 4000/)).toBeInTheDocument();
    await user.clear(drain);
    await user.type(drain, '5');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/secondary addresses .* were updated/)).toBeInTheDocument();
    expect(
      getRequestBodies(
        fetchMock,
        'POST',
        `${NAT_GATEWAYS_API}/${NAT_ID}/secondary-addresses/removal`,
      ),
    ).toEqual([{ associationIds: ['eipassoc-0bbb'], maxDrainDurationSeconds: 5 }]);
  });

  it('should add a chosen address to a private gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LOOKUPS,
      [`${SUBNETS_API}?vpcId=vpc-0aaa`]: LOOKUPS[SUBNETS_API]!,
      [`${NAT_GATEWAYS_API}/${NAT_ID}`]: {
        body: {
          natGateway: natGateway({
            connectivityType: 'private',
            addresses: [address({ allocationId: null, associationId: null, publicIp: null })],
          }),
        },
      },
      [`POST ${NAT_GATEWAYS_API}/${NAT_ID}/secondary-addresses`]: { status: 204 },
    });
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Enter an address' }));
    await user.type(screen.getByRole('textbox', { name: 'New private IPv4 address' }), '10.0.1.21');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(/secondary addresses .* were updated/)).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', `${NAT_GATEWAYS_API}/${NAT_ID}/secondary-addresses`),
    ).toEqual([{ privateIpAddresses: ['10.0.1.21'] }]);
  });
});
