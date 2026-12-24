import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { downloadTextFile } from '../../../utils/download-text-file';
import {
  transitGateway,
  TRANSIT_GATEWAY_ID,
  TRANSIT_GATEWAYS_API,
} from '../transit-gateways/transit-gateway-test-data';
import {
  CONNECTION_API,
  CONNECTION_ID,
  CONNECTIONS_API,
  CUSTOMER_GATEWAY,
  PRE_SHARED_KEY,
  SECOND_TUNNEL_ADDRESS,
  VIRTUAL_PRIVATE_GATEWAY,
  vpnConnection,
} from './vpn-connection-test-data';

vi.mock('../../../utils/download-text-file', () => ({ downloadTextFile: vi.fn() }));

const LIST_PATH = '/vpc/vpn-connections';
const DETAILS_PATH = `${LIST_PATH}/${CONNECTION_ID}`;
const LOG_GROUP_ARN = 'arn:aws:logs:us-east-1:000000000000:log-group:/vpn/tunnels';
const GATEWAY_MOCKS = {
  '/api/vpc/customer-gateways': { body: { customerGateways: [CUSTOMER_GATEWAY] } },
  '/api/vpc/virtual-private-gateways': {
    body: { virtualPrivateGateways: [VIRTUAL_PRIVATE_GATEWAY] },
  },
};

async function openActions(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('radio', { name: `Select ${CONNECTION_ID}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
}

afterEach(() => {
  vi.mocked(downloadTextFile).mockClear();
});

describe('Site-to-Site VPN connections list', () => {
  it('should keep the success message when the list drops the deleted connection', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [CONNECTIONS_API]: () => ({ body: { vpnConnections: isDeleted ? [] : [vpnConnection()] } }),
      [`DELETE ${CONNECTION_API}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);
    await openActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Delete VPN connection' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.type(dialog.getByPlaceholderText('delete'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`VPN connection ${CONNECTION_ID} was deleted.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No VPN connections')).toBeInTheDocument();
  });

  it('should save the configuration file', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [CONNECTIONS_API]: { body: { vpnConnections: [vpnConnection()] } },
      [`${CONNECTION_API}/configuration`]: { body: { configuration: '<vpn_connection/>' } },
    });
    renderApp(LIST_PATH);
    await openActions(user);

    // Act
    await user.click(screen.getByRole('menuitem', { name: 'Download configuration' }));

    // Assert
    await waitFor(() =>
      expect(downloadTextFile).toHaveBeenCalledWith(
        `${CONNECTION_ID}.xml`,
        '<vpn_connection/>',
        'application/xml',
      ),
    );
    expect(
      await screen.findByText(`The configuration of ${CONNECTION_ID} was downloaded.`),
    ).toBeInTheDocument();
  });

  it('should say that the file for a transit gateway has no ASN of the AWS side', async () => {
    // Arrange
    const user = userEvent.setup();
    const connection = vpnConnection({
      transitGatewayId: 'tgw-0aaa',
      virtualPrivateGatewayId: null,
    });
    mockApi({
      [CONNECTIONS_API]: { body: { vpnConnections: [connection] } },
      [`${CONNECTION_API}/configuration`]: { body: { configuration: '<vpn_connection/>' } },
    });
    renderApp(LIST_PATH);
    await openActions(user);

    // Act
    await user.click(screen.getByRole('menuitem', { name: 'Download configuration' }));

    // Assert
    expect(await screen.findByText(/Enter the ASN of tgw-0aaa there\./)).toBeInTheDocument();
  });

  it('should not offer static routes for a connection with dynamic routing', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [CONNECTIONS_API]: { body: { vpnConnections: [vpnConnection({ staticRoutesOnly: false })] } },
    });
    renderApp(LIST_PATH);

    // Act
    await openActions(user);

    // Assert
    expect(
      screen.getByRole('menuitem', { name: /Edit static routes/ }),
    ).toHaveAccessibleDescription('The connection uses dynamic routing.');
  });
});

describe('Create VPN connection', () => {
  it('should create a connection with static routes between two existing gateways', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...GATEWAY_MOCKS,
      [`POST ${CONNECTIONS_API}`]: { status: 201, body: { vpnConnection: vpnConnection() } },
      [CONNECTION_API]: { body: { vpnConnection: vpnConnection() } },
    });
    renderApp(`${LIST_PATH}/create`);
    const createButton = await screen.findByRole('button', { name: 'Create VPN connection' });

    // Act
    await user.click(createButton);
    expect(await screen.findByText('Select a virtual private gateway.')).toBeInTheDocument();
    expect(screen.getByText('Select a customer gateway.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Virtual private gateway/ }));
    await user.click(await screen.findByRole('option', { name: /vgw-0aaa/ }));
    await user.click(screen.getByRole('button', { name: /^Customer gateway ID/ }));
    await user.click(await screen.findByRole('option', { name: /cgw-0aaa/ }));
    await user.click(screen.getByRole('radio', { name: 'Static' }));
    await user.click(screen.getByRole('button', { name: 'Add static route' }));
    const prefix = screen.getByRole('textbox', { name: /Static IP prefix 1/ });
    await user.type(prefix, 'office');
    // The attribute editor renders its message a second time for screen readers
    expect(
      screen.getAllByText('Enter a CIDR block in the format 10.0.0.0/16.')[0],
    ).toBeInTheDocument();
    await user.clear(prefix);
    await user.type(prefix, '192.168.0.9/24');
    await user.click(createButton);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: CONNECTION_ID }),
    ).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', CONNECTIONS_API);
    expect(body).toMatchObject({
      target: { virtualPrivateGatewayId: 'vgw-0aaa' },
      customerGateway: { id: 'cgw-0aaa' },
      staticRoutesOnly: true,
      staticRoutes: ['192.168.0.0/24'],
      localNetworkCidr: '0.0.0.0/0',
      remoteNetworkCidr: '0.0.0.0/0',
      tunnels: [{ ikeVersions: ['ikev1', 'ikev2'] }, { startupAction: 'add' }],
    });
  });

  it('should create a connection to a transit gateway with IPv6 inside the tunnels', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...GATEWAY_MOCKS,
      [TRANSIT_GATEWAYS_API]: { body: { transitGateways: [transitGateway()] } },
      [`POST ${CONNECTIONS_API}`]: { status: 201, body: { vpnConnection: vpnConnection() } },
      [CONNECTION_API]: { body: { vpnConnection: vpnConnection() } },
    });
    renderApp(`${LIST_PATH}/create`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Transit gateway' }));
    await user.click(screen.getByRole('button', { name: /^Transit gateway/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(TRANSIT_GATEWAY_ID) }));
    await user.click(screen.getByRole('button', { name: /^Customer gateway ID/ }));
    await user.click(await screen.findByRole('option', { name: /cgw-0aaa/ }));
    await user.click(screen.getByRole('radio', { name: 'Static' }));
    expect(screen.queryByRole('button', { name: 'Add static route' })).not.toBeInTheDocument();
    for (const group of ['Tunnel inside IP version', 'Outside IP address type']) {
      const choices = within(screen.getByRole('radiogroup', { name: group }));
      await user.click(choices.getByRole('radio', { name: 'IPv6' }));
    }
    await user.click(screen.getByRole('radio', { name: 'Large' }));
    await user.click(screen.getByRole('checkbox', { name: /^Enable acceleration/ }));
    await user.click(screen.getByRole('button', { name: 'Create VPN connection' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: CONNECTION_ID });
    const [body] = getRequestBodies(fetchMock, 'POST', CONNECTIONS_API);
    expect(body).toMatchObject({
      target: { transitGatewayId: TRANSIT_GATEWAY_ID },
      staticRoutesOnly: true,
      staticRoutes: [],
      insideIpVersion: 'ipv6',
      outsideIpAddressType: 'Ipv6',
      tunnelBandwidth: 'large',
      enableAcceleration: true,
      localNetworkCidr: '::/0',
      remoteNetworkCidr: '::/0',
    });
  });

  it('should open a tunnel section that has an error', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(GATEWAY_MOCKS);
    renderApp(`${LIST_PATH}/create`);
    const section = await screen.findByRole('button', { name: /Tunnel 1 options/ });
    await user.click(section);
    await user.type(screen.getByLabelText('Pre-shared key for tunnel 1'), '0starts_with_zero');
    await user.click(section);
    expect(section).toHaveAttribute('aria-expanded', 'false');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create VPN connection' }));

    // Assert
    expect(section).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/The key cannot start with 0\./)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CONNECTIONS_API)).toEqual([]);
  });

  it('should show a block that another tunnel has at its field, until it is changed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      ...GATEWAY_MOCKS,
      [`POST ${CONNECTIONS_API}`]: {
        status: 409,
        body: errorBody(
          'TUNNEL_INSIDE_CIDR_IN_USE',
          'Another VPN tunnel has the inside CIDR block 169.254.71.0/30. The tunnels of deleted connections keep their blocks.',
        ),
      },
    });
    renderApp(`${LIST_PATH}/create`);
    await user.click(await screen.findByRole('button', { name: /^Virtual private gateway/ }));
    await user.click(await screen.findByRole('option', { name: /vgw-0aaa/ }));
    await user.click(screen.getByRole('button', { name: /^Customer gateway ID/ }));
    await user.click(await screen.findByRole('option', { name: /cgw-0aaa/ }));
    const section = screen.getByRole('button', { name: /Tunnel 2 options/ });
    await user.click(section);
    await user.type(
      screen.getByRole('textbox', { name: 'Inside IPv4 CIDR for tunnel 2' }),
      '169.254.71.0/30',
    );
    await user.click(section);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create VPN connection' }));

    // Assert
    expect(await screen.findByText(/^Another VPN tunnel has this block\./)).toBeInTheDocument();
    const field = screen.getByRole('textbox', { name: 'Inside IPv4 CIDR for tunnel 2' });
    await waitFor(() => expect(field).toHaveFocus());
    await user.type(field, '{Backspace}{Backspace}{Backspace}{Backspace}4/30');
    expect(screen.queryByText(/^Another VPN tunnel has this block\./)).not.toBeInTheDocument();
  });

  it('should send the settings of a new customer gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...GATEWAY_MOCKS,
      [`POST ${CONNECTIONS_API}`]: { status: 201, body: { vpnConnection: vpnConnection() } },
      [CONNECTION_API]: { body: { vpnConnection: vpnConnection() } },
    });
    renderApp(`${LIST_PATH}/create`);
    await user.click(await screen.findByRole('button', { name: /^Virtual private gateway/ }));
    await user.click(await screen.findByRole('option', { name: /vgw-0aaa/ }));

    // Act
    await user.click(screen.getByRole('radio', { name: 'New' }));
    await user.type(screen.getByRole('textbox', { name: 'IP address' }), '198.51.100.20');
    await user.click(screen.getByRole('button', { name: 'Create VPN connection' }));

    // Assert
    await screen.findByRole('heading', { level: 1, name: CONNECTION_ID });
    const [body] = getRequestBodies(fetchMock, 'POST', CONNECTIONS_API);
    expect(body).toMatchObject({
      customerGateway: { bgpAsn: 65000, ipAddress: '198.51.100.20' },
      staticRoutesOnly: false,
      staticRoutes: [],
    });
  });
});

describe('VPN connection details', () => {
  it('should hide a pre-shared key until it is asked for', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [CONNECTION_API]: { body: { vpnConnection: vpnConnection() } } });
    renderApp(DETAILS_PATH);
    expect(await screen.findByRole('cell', { name: SECOND_TUNNEL_ADDRESS })).toBeInTheDocument();
    expect(screen.getByText(/it brings no tunnel up/)).toBeInTheDocument();
    expect(screen.queryByText(PRE_SHARED_KEY)).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: /Tunnel 1 options/ }));
    const [showButton] = screen.getAllByRole('button', { name: 'Show pre-shared key' });
    await user.click(showButton!);

    // Assert
    expect(screen.getByText(PRE_SHARED_KEY)).toBeInTheDocument();
  });

  it('should refresh a static route until it is available', async () => {
    // Arrange
    let isRead = false;
    mockApi({
      [CONNECTION_API]: () => {
        const state = isRead ? 'available' : 'pending';
        isRead = true;
        const route = { destinationCidrBlock: '192.168.0.0/24', source: 'Static', state };
        // The connection itself is in a state of its own, so only the route says "Available"
        return {
          body: { vpnConnection: vpnConnection({ state: 'deleted', staticRoutes: [route] }) },
        };
      },
    });

    // Act
    renderApp(`${DETAILS_PATH}?tab=static-routes`);

    // Assert
    expect(await screen.findByText('Pending')).toBeInTheDocument();
    expect(await screen.findByText('Available', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('should show the not-found state for a missing connection', async () => {
    // Arrange
    mockApi({
      [CONNECTION_API]: {
        status: 404,
        body: errorBody('InvalidVpnConnectionID.NotFound', 'does not exist'),
      },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByText('VPN connection not found')).toBeInTheDocument();
  });

  it('should list the connections of a gateway on its page', async () => {
    // Arrange
    mockApi({
      '/api/vpc/customer-gateways/cgw-0aaa': { body: { customerGateway: CUSTOMER_GATEWAY } },
      [CONNECTIONS_API]: {
        body: {
          vpnConnections: [
            vpnConnection(),
            vpnConnection({ vpnConnectionId: 'vpn-0bbb', customerGatewayId: 'cgw-0bbb' }),
          ],
        },
      },
    });

    // Act
    renderApp('/vpc/customer-gateways/cgw-0aaa');

    // Assert
    expect(await screen.findByRole('link', { name: CONNECTION_ID })).toHaveAttribute(
      'href',
      DETAILS_PATH,
    );
    expect(screen.queryByRole('link', { name: 'vpn-0bbb' })).not.toBeInTheDocument();
  });
});

describe('changes of a VPN connection', () => {
  it.each(['edit-static-routes', 'modify-options', 'modify-tunnel-options'])(
    'should show the not-found state on %s of a deleted connection',
    async (segment) => {
      // Arrange
      mockApi({
        [CONNECTION_API]: { body: { vpnConnection: vpnConnection({ state: 'deleted' }) } },
      });

      // Act
      renderApp(`${DETAILS_PATH}/${segment}`);

      // Assert
      expect(await screen.findByText('VPN connection not found')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    },
  );

  it('should say why a dynamic connection has no static routes to edit', async () => {
    // Arrange
    mockApi({
      [CONNECTION_API]: { body: { vpnConnection: vpnConnection({ staticRoutesOnly: false }) } },
    });

    // Act
    renderApp(`${DETAILS_PATH}/edit-static-routes`);

    // Assert
    expect(await screen.findByText('The connection uses dynamic routing.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('should save the static routes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [CONNECTION_API]: { body: { vpnConnection: vpnConnection() } },
      [`PUT ${CONNECTION_API}/static-routes`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/edit-static-routes`);
    await user.click(await screen.findByRole('button', { name: 'Add static route' }));

    // Act
    const added = screen.getByRole('textbox', { name: /Static IP prefix 2/ });
    await user.type(added, '192.168.0.0/24');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('This prefix is already in the list.')).toBeInTheDocument();
    await user.clear(added);
    await user.type(added, '192.168.1.0/24');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`The static routes of VPN connection ${CONNECTION_ID} were updated.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${CONNECTION_API}/static-routes`)).toEqual([
      {
        cidrBlocks: ['192.168.0.0/24', '192.168.1.0/24'],
        previousCidrBlocks: ['192.168.0.0/24'],
      },
    ]);
  });

  it('should save the network CIDRs, with an empty field for every network', async () => {
    // Arrange
    const user = userEvent.setup();
    const connection = vpnConnection({ localNetworkCidr: '192.168.0.0/16' });
    const fetchMock = mockApi({
      [CONNECTION_API]: { body: { vpnConnection: connection } },
      [`PATCH ${CONNECTION_API}/options`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/modify-options`);
    await user.clear(await screen.findByRole('textbox', { name: /^Local IPv4 network CIDR/ }));
    const remote = screen.getByRole('textbox', { name: /^Remote IPv4 network CIDR/ });
    await user.clear(remote);

    // Act
    await user.type(remote, '10.0.0.0/8');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`The options of VPN connection ${CONNECTION_ID} were updated.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', `${CONNECTION_API}/options`)).toEqual([
      { localNetworkCidr: '0.0.0.0/0', remoteNetworkCidr: '10.0.0.0/8' },
    ]);
  });

  it('should save another bandwidth for a connection to a transit gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    const connection = vpnConnection({
      virtualPrivateGatewayId: null,
      transitGatewayId: TRANSIT_GATEWAY_ID,
    });
    const fetchMock = mockApi({
      [CONNECTION_API]: { body: { vpnConnection: connection } },
      [`PATCH ${CONNECTION_API}/options`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/modify-options`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Large' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`The options of VPN connection ${CONNECTION_ID} were updated.`);
    expect(getRequestBodies(fetchMock, 'PATCH', `${CONNECTION_API}/options`)).toEqual([
      { tunnelBandwidth: 'large' },
    ]);
  });

  it('should save only the changed options of the selected tunnel', async () => {
    // Arrange
    const user = userEvent.setup();
    const tunnelApi = `${CONNECTION_API}/tunnels/${SECOND_TUNNEL_ADDRESS}`;
    const fetchMock = mockApi({
      [CONNECTION_API]: { body: { vpnConnection: vpnConnection() } },
      [`PATCH ${tunnelApi}`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/modify-tunnel-options`);
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Select a tunnel.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^VPN tunnel outside IP address/ }));
    await user.click(await screen.findByRole('option', { name: /\(tunnel 2\)/ }));
    expect(screen.getByText(/it brings no tunnel up/)).toBeInTheDocument();
    const lifetime = screen.getByRole('textbox', { name: 'Phase 2 lifetime (seconds)' });

    // Act
    await user.clear(lifetime);
    await user.type(lifetime, '1800');
    await user.click(screen.getByRole('button', { name: /^Startup action/ }));
    await user.click(await screen.findByRole('option', { name: /AWS starts/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(
        `Tunnel ${SECOND_TUNNEL_ADDRESS} of VPN connection ${CONNECTION_ID} was updated.`,
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', tunnelApi)).toEqual([
      { phase2LifetimeSeconds: 1800, startupAction: 'start' },
    ]);
  });

  it('should hide the saved pre-shared key in the form until it is asked for', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [CONNECTION_API]: { body: { vpnConnection: vpnConnection() } } });
    renderApp(`${DETAILS_PATH}/modify-tunnel-options`);
    await user.click(await screen.findByRole('button', { name: /^VPN tunnel outside IP address/ }));
    await user.click(await screen.findByRole('option', { name: /\(tunnel 1\)/ }));
    const field = screen.getByLabelText('Pre-shared key for tunnel 1');
    expect(field).toHaveValue(PRE_SHARED_KEY);
    expect(field).toHaveAttribute('type', 'password');

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Show pre-shared key' }));

    // Assert
    expect(field).toHaveAttribute('type', 'text');
  });

  it('should ask for a log group and save the activity log of a tunnel', async () => {
    // Arrange
    const user = userEvent.setup();
    const tunnelApi = `${CONNECTION_API}/tunnels/${SECOND_TUNNEL_ADDRESS}`;
    const fetchMock = mockApi({
      [CONNECTION_API]: { body: { vpnConnection: vpnConnection() } },
      '/api/cloudwatch/log-groups': {
        body: { logGroups: [{ name: '/vpn/tunnels', arn: `${LOG_GROUP_ARN}:*` }] },
      },
      [`PATCH ${tunnelApi}`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/modify-tunnel-options`);
    await user.click(await screen.findByRole('button', { name: /^VPN tunnel outside IP address/ }));
    await user.click(await screen.findByRole('option', { name: /\(tunnel 2\)/ }));

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Tunnel activity log/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Select a log group.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Amazon CloudWatch log group/ }));
    await user.click(await screen.findByRole('option', { name: '/vpn/tunnels' }));
    await user.click(screen.getByRole('button', { name: /^Output format/ }));
    await user.click(await screen.findByRole('option', { name: 'text' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', tunnelApi)).toEqual([
        { activityLog: { logGroupArn: LOG_GROUP_ARN, outputFormat: 'text' } },
      ]),
    );
  });

  it('should link the log group of a tunnel log on the details page', async () => {
    // Arrange
    const user = userEvent.setup();
    const connection = vpnConnection();
    const [first] = connection.tunnels;
    first!.settings.bgpLog = { logGroupArn: LOG_GROUP_ARN, outputFormat: 'json' };
    mockApi({ [CONNECTION_API]: { body: { vpnConnection: connection } } });
    renderApp(DETAILS_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Tunnel 1 options' }));

    // Assert
    expect(screen.getByRole('link', { name: '/vpn/tunnels' })).toHaveAttribute(
      'href',
      '/cloudwatch/log-groups/%2Fvpn%2Ftunnels',
    );
  });

  it('should renew the certificate of the selected tunnel', async () => {
    // Arrange
    const user = userEvent.setup();
    const certificateApi = `${CONNECTION_API}/tunnels/${SECOND_TUNNEL_ADDRESS}/certificate`;
    const connection = vpnConnection({ usesCertificate: true });
    const fetchMock = mockApi({
      [CONNECTIONS_API]: { body: { vpnConnections: [connection] } },
      [CONNECTION_API]: { body: { vpnConnection: connection } },
      [`POST ${certificateApi}`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await openActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Modify VPN tunnel certificate' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(await dialog.findByRole('button', { name: /^VPN tunnel outside IP address/ }));
    await user.click(await screen.findByRole('option', { name: /\(tunnel 2\)/ }));
    await user.click(dialog.getByRole('button', { name: 'Modify certificate' }));

    // Assert
    expect(await screen.findByText(/has a new certificate\./)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(([url]) => String(url).includes('/certificate')),
    ).toHaveLength(1);
  });
});
