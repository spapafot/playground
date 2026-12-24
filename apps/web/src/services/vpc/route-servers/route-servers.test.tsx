import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { routeTable } from '../route-tables/route-table-test-data';
import { createSubnet, NETWORK_MOCKS, SUBNET_ID, VPC_ID } from '../subnets/subnet-test-data';
import type {
  RouteServerEndpoint,
  RouteServerPeer,
  RouteServerPropagation,
  RouteServerSummary,
} from './route-servers-api';

const SERVERS_API = '/api/vpc/route-servers';
const SERVER_ID = 'rs-0aaa';
const SERVER_API = `${SERVERS_API}/${SERVER_ID}`;
const LIST_PATH = '/vpc/route-servers';
const DETAILS_PATH = `${LIST_PATH}/${SERVER_ID}`;
const ENDPOINT_ID = 'rse-0aaa';
const PEER_ID = 'rsp-0aaa';

function routeServer(overrides: Partial<RouteServerSummary> = {}): RouteServerSummary {
  return {
    routeServerId: SERVER_ID,
    name: 'edge',
    state: 'available',
    amazonSideAsn: 65001,
    vpcId: VPC_ID,
    associationState: 'associated',
    persistRoutesState: 'disabled',
    persistRoutesDuration: null,
    tags: [{ key: 'Name', value: 'edge' }],
    ...overrides,
  };
}
const DETACHED = routeServer({ vpcId: null, associationState: null });

function endpoint(overrides: Partial<RouteServerEndpoint> = {}): RouteServerEndpoint {
  return {
    endpointId: ENDPOINT_ID,
    name: 'edge-a',
    state: 'available',
    failureReason: null,
    subnetId: SUBNET_ID,
    networkInterfaceId: 'eni-0aaa',
    networkInterfaceAddress: '10.0.1.20',
    tags: [],
    ...overrides,
  };
}

function peer(overrides: Partial<RouteServerPeer> = {}): RouteServerPeer {
  return {
    peerId: PEER_ID,
    name: 'firewall',
    state: 'available',
    failureReason: null,
    endpointId: ENDPOINT_ID,
    peerAddress: '10.0.1.50',
    peerAsn: 65002,
    livenessDetection: 'bgp-keepalive',
    bgpStatus: 'down',
    bfdStatus: null,
    tags: [],
    ...overrides,
  };
}

interface ServerParts {
  server?: RouteServerSummary;
  endpoints?: RouteServerEndpoint[];
  peers?: RouteServerPeer[];
  propagations?: RouteServerPropagation[];
}

function serverMocks({
  server = routeServer(),
  endpoints = [],
  peers = [],
  propagations = [],
}: ServerParts = {}) {
  return {
    ...NETWORK_MOCKS,
    [SERVER_API]: { body: { routeServer: server } },
    [`${SERVER_API}/endpoints`]: { body: { endpoints } },
    [`${SERVER_API}/peers`]: { body: { peers } },
    [`${SERVER_API}/propagations`]: { body: { propagations } },
  };
}

type User = ReturnType<typeof userEvent.setup>;

async function openRowAction(user: User, rowId: string, menu: string, action: string) {
  await user.click(await screen.findByRole('radio', { name: `Select ${rowId}` }));
  await user.click(screen.getByRole('button', { name: menu }));
  await user.click(screen.getByRole('menuitem', { name: action }));
  return within(await screen.findByRole('dialog'));
}

describe('Route servers list', () => {
  it('should not offer to delete a route server with a VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [SERVERS_API]: { body: { routeServers: [routeServer()] } } });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${SERVER_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(
      screen.getByRole('menuitem', { name: /Delete route server/ }),
    ).toHaveAccessibleDescription(`Disassociate it from ${VPC_ID} first.`);
  });

  it('should delete a route server without a VPC and keep the message', async () => {
    // Arrange
    const user = userEvent.setup();
    let servers = [DETACHED];
    mockApi({
      [SERVERS_API]: () => ({ body: { routeServers: servers } }),
      [`DELETE ${SERVER_API}`]: () => {
        servers = [];
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);

    // Act
    const dialog = await openRowAction(user, SERVER_ID, 'Actions', 'Delete route server');
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('No route servers')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${SERVER_ID}.*deleted`))).toBeInTheDocument();
  });

  it('should save how long routes are kept', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [SERVERS_API]: { body: { routeServers: [routeServer()] } },
      [`PATCH ${SERVER_API}`]: { status: 204 },
    });
    renderApp(LIST_PATH);

    // Act
    const dialog = await openRowAction(user, SERVER_ID, 'Actions', 'Modify route server');
    expect(dialog.queryByRole('button', { name: /^Persist duration/ })).not.toBeInTheDocument();
    await user.click(dialog.getByRole('radio', { name: 'Enable' }));
    await user.click(dialog.getByRole('button', { name: /^Persist duration/ }));
    await user.click(await dialog.findByRole('option', { name: '3 minutes' }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Route server ${SERVER_ID} was modified.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', SERVER_API)).toEqual([
      { persistRoutesDuration: 3 },
    ]);
  });

  it('should stop keeping routes', async () => {
    // Arrange
    const user = userEvent.setup();
    const persisting = routeServer({ persistRoutesState: 'enabled', persistRoutesDuration: 2 });
    const fetchMock = mockApi({
      [SERVERS_API]: { body: { routeServers: [persisting] } },
      [`PATCH ${SERVER_API}`]: { status: 204 },
    });
    renderApp(LIST_PATH);

    // Act
    const dialog = await openRowAction(user, SERVER_ID, 'Actions', 'Modify route server');
    await user.click(dialog.getByRole('radio', { name: 'Disable' }));
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Route server ${SERVER_ID} was modified.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', SERVER_API)).toEqual([
      { persistRoutesDuration: null },
    ]);
  });
});

describe('Create route server', () => {
  it('should ask for a valid ASN, then create the route server and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...serverMocks({ server: DETACHED }),
      [`POST ${SERVERS_API}`]: { status: 201, body: { routeServer: DETACHED } },
    });
    renderApp(`${LIST_PATH}/create`);
    const asn = await screen.findByRole('textbox', { name: 'Amazon side ASN' });
    const createButton = screen.getByRole('button', { name: 'Create route server' });

    // Act
    await user.type(asn, '4294967296');
    await user.click(createButton);
    expect(
      await screen.findByText('Enter a whole number from 1 to 4294967295.'),
    ).toBeInTheDocument();
    await user.clear(asn);
    await user.type(asn, '65001');
    await user.click(createButton);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: SERVER_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SERVERS_API)).toEqual([
      { amazonSideAsn: 65001, persistRoutesDuration: null, tags: [] },
    ]);
  });
});

describe('Association of a route server', () => {
  it('should associate the route server with a VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...serverMocks({ server: DETACHED }),
      [`PUT ${SERVER_API}/association`]: { status: 204 },
    });
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Associate route server' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Associate route server' }));
    const confirmButton = dialog.getByRole('button', { name: 'Associate route server' });

    // Act
    await user.click(confirmButton);
    expect(await dialog.findByText('Select a VPC.')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: /^VPC ID/ }));
    await user.click(await dialog.findByRole('option', { name: new RegExp(VPC_ID) }));
    await user.click(confirmButton);

    // Assert
    expect(
      await screen.findByText(`Route server ${SERVER_ID} was associated with ${VPC_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${SERVER_API}/association`)).toEqual([
      { vpcId: VPC_ID },
    ]);
  });

  it('should name the VPC in the message after the route server left it', async () => {
    // Arrange
    const user = userEvent.setup();
    let current = routeServer();
    mockApi({
      ...serverMocks(),
      [SERVER_API]: () => ({ body: { routeServer: current } }),
      [`DELETE ${SERVER_API}/association`]: () => {
        current = DETACHED;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(DETAILS_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Disassociate route server' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Disassociate route server' }));

    // Assert
    expect(
      await screen.findByText(`Route server ${SERVER_ID} was disassociated from ${VPC_ID}.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No association')).toBeInTheDocument();
  });
});

describe('Route server endpoints', () => {
  const TAB_PATH = `${DETAILS_PATH}?tab=route-server-endpoints`;

  it('should need a VPC before the first endpoint', async () => {
    // Arrange
    mockApi(serverMocks({ server: DETACHED }));

    // Act
    renderApp(TAB_PATH);

    // Assert
    expect(await screen.findByText('No route server endpoints')).toBeInTheDocument();
    expect(screen.getByText(/it opens no BGP session/)).toBeInTheDocument();
    for (const button of screen.getAllByRole('button', { name: 'Create route server endpoint' })) {
      expect(button).toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('should report a list that fails to load', async () => {
    // Arrange
    mockApi({
      ...serverMocks(),
      [`${SERVER_API}/endpoints`]: {
        status: 400,
        body: errorBody('InvalidParameterValue', 'The list failed.'),
      },
    });

    // Act
    renderApp(TAB_PATH);

    // Assert
    expect(await screen.findByText(/The list failed\./)).toBeInTheDocument();
  });

  it('should create an endpoint in a subnet of the VPC and return to the tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...serverMocks({ endpoints: [endpoint()] }),
      [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: { body: { subnets: [createSubnet()] } },
      [`POST ${SERVER_API}/endpoints`]: { status: 201, body: { endpoint: endpoint() } },
    });
    renderApp(`${DETAILS_PATH}/create-endpoint`);
    const createButton = await screen.findByRole('button', {
      name: 'Create route server endpoint',
    });

    // Act
    await user.click(createButton);
    expect(await screen.findByText('Select a subnet.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'edge-a');
    await user.click(screen.getByRole('button', { name: /^Subnet/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_ID) }));
    await user.click(createButton);

    // Assert
    expect(await screen.findByRole('rowheader', { name: ENDPOINT_ID })).toBeInTheDocument();
    expect(screen.getByText('The route server endpoint was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${SERVER_API}/endpoints`)).toEqual([
      { name: 'edge-a', subnetId: SUBNET_ID, tags: [] },
    ]);
  });

  it('should offer no endpoint form for a route server without a VPC', async () => {
    // Arrange
    mockApi(serverMocks({ server: DETACHED }));

    // Act
    renderApp(`${DETAILS_PATH}/create-endpoint`);

    // Assert
    expect(
      await screen.findByText('Associate the route server with a VPC first.'),
    ).toBeInTheDocument();
  });

  it('should delete an endpoint and keep the message', async () => {
    // Arrange
    const user = userEvent.setup();
    let endpoints = [endpoint()];
    mockApi({
      ...serverMocks(),
      [`${SERVER_API}/endpoints`]: () => ({ body: { endpoints } }),
      [`DELETE ${SERVER_API}/endpoints/${ENDPOINT_ID}`]: () => {
        endpoints = [];
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(TAB_PATH);

    // Act
    const dialog = await openRowAction(
      user,
      ENDPOINT_ID,
      'Actions for route server endpoints',
      'Delete route server endpoint',
    );
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('No route server endpoints')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${ENDPOINT_ID}.*deleted`))).toBeInTheDocument();
  });
});

describe('Route server peers', () => {
  const TAB_PATH = `${DETAILS_PATH}?tab=route-server-peers`;

  it('should need an endpoint that is not deleted before the first peer', async () => {
    // Arrange
    mockApi(serverMocks({ endpoints: [endpoint({ state: 'deleted' })] }));

    // Act
    renderApp(TAB_PATH);

    // Assert
    expect(await screen.findByText('No route server peers')).toBeInTheDocument();
    await waitFor(() => {
      for (const button of screen.getAllByRole('button', { name: 'Create route server peer' })) {
        expect(button).toHaveAttribute('aria-disabled', 'true');
      }
    });
  });

  it('should say on the create page that the first peer needs an endpoint', async () => {
    // Arrange
    mockApi(serverMocks({ endpoints: [endpoint({ state: 'deleted' })] }));

    // Act
    renderApp(`${DETAILS_PATH}/create-peer`);

    // Assert
    expect(await screen.findByText('Create a route server endpoint first.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Peer address' })).not.toBeInTheDocument();
  });

  it.each(['create-peer', 'create-endpoint'])(
    'should show the not-found state on %s of a deleted route server',
    async (segment) => {
      // Arrange
      mockApi(serverMocks({ server: { ...DETACHED, state: 'deleted' } }));

      // Act
      renderApp(`${DETAILS_PATH}/${segment}`);

      // Assert
      expect(await screen.findByText('Route server not found')).toBeInTheDocument();
    },
  );

  it('should show the state of both sessions', async () => {
    // Arrange
    mockApi(
      serverMocks({
        endpoints: [endpoint()],
        peers: [peer({ livenessDetection: 'bfd', bgpStatus: 'up', bfdStatus: 'down' })],
      }),
    );

    // Act
    renderApp(TAB_PATH);

    // Assert
    const row = within((await screen.findByRole('rowheader', { name: PEER_ID })).closest('tr')!);
    expect(row.getByRole('cell', { name: 'BFD' })).toBeInTheDocument();
    expect(row.getByRole('cell', { name: 'Up' })).toBeInTheDocument();
    expect(row.getByRole('cell', { name: 'Down' })).toBeInTheDocument();
  });

  it('should validate the peer, then create it and return to the tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...serverMocks({
        endpoints: [endpoint(), endpoint({ endpointId: 'rse-0ddd', state: 'deleted' })],
        peers: [peer()],
      }),
      [`POST ${SERVER_API}/peers`]: { status: 201, body: { peer: peer() } },
    });
    renderApp(`${DETAILS_PATH}/create-peer`);
    const createButton = await screen.findByRole('button', { name: 'Create route server peer' });

    // Act
    await user.click(createButton);
    expect(await screen.findByText('Select a route server endpoint.')).toBeInTheDocument();
    expect(screen.getByText('Enter an IPv4 address.')).toBeInTheDocument();
    expect(screen.getByText('Enter a whole number from 1 to 4294967295.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Route server endpoint ID/ }));
    await screen.findByRole('option', { name: new RegExp(ENDPOINT_ID) });
    expect(screen.queryByRole('option', { name: /rse-0ddd/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: new RegExp(ENDPOINT_ID) }));
    await user.type(screen.getByRole('textbox', { name: 'Peer address' }), '10.0.1.50');
    await user.type(screen.getByRole('textbox', { name: 'Peer ASN' }), '65002');
    await user.click(screen.getByRole('radio', { name: /^BFD/ }));
    await user.click(createButton);

    // Assert
    expect(await screen.findByRole('rowheader', { name: PEER_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${SERVER_API}/peers`)).toEqual([
      {
        endpointId: ENDPOINT_ID,
        peerAddress: '10.0.1.50',
        peerAsn: 65002,
        livenessDetection: 'bfd',
        tags: [],
      },
    ]);
  });
});

describe('Propagations of a route server', () => {
  const TAB_PATH = `${DETAILS_PATH}?tab=propagations`;
  const TAKEN = { routeTableId: 'rtb-0aaa', state: 'available' };

  it('should offer only the route tables without a propagation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...serverMocks({ propagations: [TAKEN] }),
      [`/api/vpc/route-tables?vpcId=${VPC_ID}`]: {
        body: {
          routeTables: [
            routeTable({ routeTableId: 'rtb-0aaa' }),
            routeTable({ routeTableId: 'rtb-0bbb' }),
          ],
        },
      },
      [`PUT ${SERVER_API}/propagations/rtb-0bbb`]: { status: 204 },
    });
    renderApp(TAB_PATH);
    await screen.findByRole('link', { name: 'rtb-0aaa' });
    await user.click(screen.getByRole('button', { name: 'Enable propagation' }));
    const dialog = within(await screen.findByRole('dialog'));
    const confirmButton = dialog.getByRole('button', { name: 'Enable propagation' });

    // Act
    await user.click(confirmButton);
    expect(await dialog.findByText('Select a route table.')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: /^Route table/ }));
    await dialog.findByRole('option', { name: /rtb-0bbb/ });
    expect(dialog.queryByRole('option', { name: /rtb-0aaa/ })).not.toBeInTheDocument();
    await user.click(dialog.getByRole('option', { name: /rtb-0bbb/ }));
    await user.click(confirmButton);

    // Assert
    expect(await screen.findByText('The propagation to rtb-0bbb was enabled.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${SERVER_API}/propagations/rtb-0bbb`)).toHaveLength(
      1,
    );
  });

  it('should name the refused route table after another one is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...serverMocks({ propagations: [] }),
      [`/api/vpc/route-tables?vpcId=${VPC_ID}`]: {
        body: {
          routeTables: [
            routeTable({ routeTableId: 'rtb-0aaa' }),
            routeTable({ routeTableId: 'rtb-0bbb' }),
          ],
        },
      },
      [`PUT ${SERVER_API}/propagations/rtb-0aaa`]: {
        status: 409,
        body: errorBody('IncorrectState', 'It already propagates routes to rtb-0aaa.'),
      },
    });
    renderApp(TAB_PATH);
    const [enableButton] = await screen.findAllByRole('button', { name: 'Enable propagation' });
    if (enableButton) await user.click(enableButton);
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /^Route table/ }));
    await user.click(await dialog.findByRole('option', { name: /rtb-0aaa/ }));
    await user.click(dialog.getByRole('button', { name: 'Enable propagation' }));
    await dialog.findByText('Failed to enable the propagation to rtb-0aaa');

    // Act
    await user.click(dialog.getByRole('button', { name: /^Route table/ }));
    await user.click(await dialog.findByRole('option', { name: /rtb-0bbb/ }));

    // Assert
    expect(dialog.getByText('Failed to enable the propagation to rtb-0aaa')).toBeInTheDocument();
  });

  it('should disable a propagation and keep the message', async () => {
    // Arrange
    const user = userEvent.setup();
    let propagations = [TAKEN];
    mockApi({
      ...serverMocks(),
      [`${SERVER_API}/propagations`]: () => ({ body: { propagations } }),
      [`DELETE ${SERVER_API}/propagations/rtb-0aaa`]: () => {
        propagations = [];
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(TAB_PATH);

    // Act
    const dialog = await openRowAction(
      user,
      'rtb-0aaa',
      'Actions for propagations',
      'Disable propagation',
    );
    await user.click(dialog.getByRole('button', { name: 'Disable propagation' }));

    // Assert
    expect(
      await screen.findByText('The propagation to rtb-0aaa was disabled.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('No propagations')).toBeInTheDocument();
  });
});
