import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { CONNECTIONS_API, vpnConnection } from '../vpn-connections/vpn-connection-test-data';
import {
  attachment,
  ATTACHMENT_ID,
  ATTACHMENTS_API,
  ROUTE_TABLE_ID,
  ROUTE_TABLES_API,
  routeTable,
  transitGateway,
  TRANSIT_GATEWAY_ID,
  TRANSIT_GATEWAYS_API,
} from './transit-gateway-test-data';

const LIST_PATH = '/vpc/transit-gateways';
const DETAILS_PATH = `${LIST_PATH}/${TRANSIT_GATEWAY_ID}`;
const GATEWAY_API = `${TRANSIT_GATEWAYS_API}/${TRANSIT_GATEWAY_ID}`;

async function openActions(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('radio', { name: `Select ${TRANSIT_GATEWAY_ID}` }));
  await user.click(screen.getByRole('button', { name: 'Actions' }));
}

describe('Transit gateways list', () => {
  it('should keep the success message when the list drops the deleted gateway', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [TRANSIT_GATEWAYS_API]: () => ({
        body: { transitGateways: isDeleted ? [] : [transitGateway()] },
      }),
      [`DELETE ${GATEWAY_API}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
      '/api/services': lateRoute({ body: { services: [] } }),
    });
    renderApp(LIST_PATH);
    await openActions(user);
    await user.click(screen.getByRole('menuitem', { name: 'Delete transit gateway' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.type(dialog.getByPlaceholderText('delete'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Transit gateway ${TRANSIT_GATEWAY_ID} was deleted.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No transit gateways')).toBeInTheDocument();
  });

  it('should not offer to modify a gateway that is still pending', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [TRANSIT_GATEWAYS_API]: { body: { transitGateways: [transitGateway({ state: 'pending' })] } },
    });
    renderApp(LIST_PATH);

    // Act
    await openActions(user);

    // Assert
    expect(
      screen.getByRole('menuitem', { name: /Modify transit gateway/ }),
    ).toHaveAccessibleDescription('It is not available yet.');
  });
});

describe('Create transit gateway', () => {
  it('should create a gateway with a CIDR block and without a default association', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${TRANSIT_GATEWAYS_API}`]: {
        status: 201,
        body: { transitGateway: transitGateway() },
      },
      [GATEWAY_API]: { body: { transitGateway: transitGateway() } },
    });
    renderApp(`${LIST_PATH}/create`);
    const createButton = await screen.findByRole('button', { name: 'Create transit gateway' });
    await user.click(screen.getByRole('checkbox', { name: /^Default route table association/ }));
    await user.click(screen.getByRole('button', { name: 'Add CIDR' }));
    const cidr = screen.getByRole('textbox', { name: /CIDR 1/ });

    // Act
    await user.type(cidr, '10.99.0.0/28');
    await user.click(createButton);
    // The attribute editor renders its message a second time for screen readers
    expect((await screen.findAllByText('An IPv4 block is /24 or larger.'))[0]).toBeInTheDocument();
    await user.clear(cidr);
    await user.type(cidr, '10.99.0.0/24');
    await user.click(createButton);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: TRANSIT_GATEWAY_ID }),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TRANSIT_GATEWAYS_API)).toEqual([
      {
        description: '',
        dnsSupport: true,
        securityGroupReferencing: false,
        vpnEcmpSupport: true,
        defaultRouteTableAssociation: false,
        defaultRouteTablePropagation: true,
        cidrBlocks: ['10.99.0.0/24'],
        tags: [],
      },
    ]);
  });
});

describe('Modify transit gateway', () => {
  it('should ask for the route table of a default that is turned on', async () => {
    // Arrange
    const user = userEvent.setup();
    const otherTable = routeTable({ routeTableId: 'tgw-rtb-0bbb', transitGatewayId: 'tgw-0bbb' });
    const fetchMock = mockApi({
      [GATEWAY_API]: { body: { transitGateway: transitGateway() } },
      [ROUTE_TABLES_API]: { body: { transitGatewayRouteTables: [routeTable(), otherTable] } },
      [`PUT ${GATEWAY_API}`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/modify`);
    await user.click(
      await screen.findByRole('checkbox', { name: /^Default route table propagation/ }),
    );
    await user.click(screen.getByRole('checkbox', { name: /^Encryption support/ }));
    const saveButton = screen.getByRole('button', { name: 'Save changes' });

    // Act
    await user.click(saveButton);
    expect(await screen.findByText('Select a route table.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Default propagation route table/ }));
    await screen.findByRole('option', { name: new RegExp(ROUTE_TABLE_ID) });
    expect(screen.queryByRole('option', { name: /tgw-rtb-0bbb/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: new RegExp(ROUTE_TABLE_ID) }));
    await user.click(saveButton);

    // Assert
    expect(
      await screen.findByText(`Transit gateway ${TRANSIT_GATEWAY_ID} was modified.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', GATEWAY_API)).toEqual([
      {
        description: 'Main hub',
        amazonSideAsn: 64512,
        dnsSupport: true,
        securityGroupReferencing: false,
        vpnEcmpSupport: true,
        defaultRouteTableAssociation: true,
        associationDefaultRouteTableId: ROUTE_TABLE_ID,
        defaultRouteTablePropagation: true,
        propagationDefaultRouteTableId: ROUTE_TABLE_ID,
        cidrBlocks: { add: [], remove: [] },
        encryptionSupport: true,
      },
    ]);
  });
});

describe('Transit gateway details', () => {
  it('should list the attachments and the VPN connections of this gateway only', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [GATEWAY_API]: { body: { transitGateway: transitGateway() } },
      [ATTACHMENTS_API]: {
        body: {
          transitGatewayAttachments: [
            attachment(),
            attachment({ attachmentId: 'tgw-attach-0bbb', transitGatewayId: 'tgw-0bbb' }),
          ],
        },
      },
      [CONNECTIONS_API]: {
        body: {
          vpnConnections: [
            vpnConnection({ virtualPrivateGatewayId: null, transitGatewayId: TRANSIT_GATEWAY_ID }),
            vpnConnection({ vpnConnectionId: 'vpn-0bbb' }),
          ],
        },
      },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: ATTACHMENT_ID })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'tgw-attach-0bbb' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Site-to-Site VPN connections' }));
    expect(await screen.findByRole('link', { name: 'vpn-0aaa' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'vpn-0bbb' })).not.toBeInTheDocument();
  });

  it('should show the not-found state for a missing gateway', async () => {
    // Arrange
    mockApi({
      [GATEWAY_API]: {
        status: 404,
        body: errorBody('InvalidTransitGatewayID.NotFound', 'does not exist'),
      },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByText('Transit gateway not found')).toBeInTheDocument();
  });
});
