import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createSubnet } from '../subnets/subnet-test-data';
import { vpcPaths } from '../vpc-paths';
import { prefixList } from '../prefix-lists/prefix-list-test-data';
import {
  ENDPOINT_ROUTE,
  IGW_ROUTE,
  ROUTE_TABLES_API,
  route,
  routeTable,
  TABLE_ID,
  TARGETS,
  VPC_ID,
} from './route-table-test-data';

const TABLE_API = `${ROUTE_TABLES_API}/${TABLE_ID}`;

function mockEditRoutes() {
  return mockApi({
    [TABLE_API]: {
      body: { routeTable: routeTable({ routes: [route(), IGW_ROUTE, ENDPOINT_ROUTE] }) },
    },
    [`${TABLE_API}/targets`]: { body: { targets: TARGETS } },
    '/api/vpc/managed-prefix-lists': {
      body: {
        prefixLists: [prefixList(), prefixList({ prefixListId: 'pl-0aws', isAwsManaged: true })],
      },
    },
    [`PUT ${TABLE_API}/routes`]: { status: 204 },
  });
}

describe('EditRoutesPage', () => {
  it('should show the local and endpoint routes read-only and the others editable', async () => {
    // Arrange
    mockEditRoutes();

    // Act
    renderApp(vpcPaths.editRoutes(TABLE_ID));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit routes' }),
    ).toBeInTheDocument();
    expect(screen.getByText('10.0.0.0/16')).toBeInTheDocument();
    expect(screen.getByText('pl-63a5400a')).toBeInTheDocument();
    expect(screen.getAllByRole('combobox', { name: /destination/ })).toHaveLength(1);
    expect(screen.getByRole('combobox', { name: 'Route 2 destination' })).toHaveValue('0.0.0.0/0');
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(1);
  });

  it('should add a route to an instance and save the editable routes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditRoutes();
    renderApp(vpcPaths.editRoutes(TABLE_ID));
    await screen.findByRole('combobox', { name: 'Route 2 destination' });
    await user.click(screen.getByRole('button', { name: 'Add route' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Route 4 destination' }), {
      target: { value: '192.168.0.0/16' },
    });
    await user.click(screen.getByRole('button', { name: /Route 4 target type/ }));
    await user.click(await screen.findByRole('option', { name: 'Instance' }));
    await user.click(screen.getByRole('button', { name: /Route 4 target (?!type)/ }));
    await user.click(await screen.findByRole('option', { name: /i-0a/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`Updated routes for ${TABLE_ID} successfully.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/routes`)).toEqual([
      {
        routes: [
          { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
          { destination: '192.168.0.0/16', targetType: 'instance', targetId: 'i-0a' },
        ],
        previousRoutes: [
          { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
        ],
      },
    ]);
  });

  it('should refuse a destination another route already uses, the local one included', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditRoutes();
    renderApp(vpcPaths.editRoutes(TABLE_ID));
    await screen.findByRole('combobox', { name: 'Route 2 destination' });
    await user.click(screen.getByRole('button', { name: 'Add route' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Route 4 destination' }), {
      target: { value: '10.0.0.0/16' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(screen.getByText('Another route already uses this destination.')).toBeInTheDocument();
    expect(screen.getByText('Choose a target type.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/routes`)).toHaveLength(0);
  });

  it('should save without a removed route', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditRoutes();
    renderApp(vpcPaths.editRoutes(TABLE_ID));
    await screen.findByRole('combobox', { name: 'Route 2 destination' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`Updated routes for ${TABLE_ID} successfully.`);
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/routes`)).toEqual([
      {
        routes: [],
        previousRoutes: [
          { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
        ],
      },
    ]);
  });
});

describe('EditRoutesPage when the routes change elsewhere', () => {
  it('should take the message of a failed save away when the next one works', async () => {
    // Arrange
    const user = userEvent.setup();
    let isRefused = true;
    mockApi({
      [TABLE_API]: { body: { routeTable: routeTable({ routes: [route(), IGW_ROUTE] }) } },
      [`${TABLE_API}/targets`]: { body: { targets: TARGETS } },
      '/api/vpc/managed-prefix-lists': { body: { prefixLists: [] } },
      [`PUT ${TABLE_API}/routes`]: () =>
        isRefused ? { status: 409, body: errorBody('Conflict', 'Changed') } : { status: 204 },
    });
    renderApp(vpcPaths.editRoutes(TABLE_ID));
    await screen.findByRole('combobox', { name: 'Route 2 destination' });
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Failed to update routes')).toBeInTheDocument();

    // Act
    isRefused = false;
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`Updated routes for ${TABLE_ID} successfully.`);
    expect(screen.queryByText('Failed to update routes')).not.toBeInTheDocument();
  });

  it('should send the routes that it showed first, also after a reload in the background', async () => {
    // Arrange
    const user = userEvent.setup();
    const routes = [route(), IGW_ROUTE];
    const fetchMock = mockApi({
      [TABLE_API]: () => ({ body: { routeTable: routeTable({ routes: [...routes] }) } }),
      [`${TABLE_API}/targets`]: { body: { targets: TARGETS } },
      '/api/vpc/managed-prefix-lists': { body: { prefixLists: [] } },
      [`PUT ${TABLE_API}/routes`]: { status: 204 },
    });
    renderApp(vpcPaths.editRoutes(TABLE_ID));
    await screen.findByRole('combobox', { name: 'Route 2 destination' });

    // Act
    routes.push({ ...IGW_ROUTE, destination: '10.8.0.0/16' });
    const loads = () => getRequestBodies(fetchMock, 'GET', TABLE_API).length;
    const loadsBefore = loads();
    act(() => onlineManager.setOnline(false));
    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(loads()).toBeGreaterThan(loadsBefore));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`Updated routes for ${TABLE_ID} successfully.`);
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/routes`)).toEqual([
      {
        routes: [],
        previousRoutes: [
          { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
        ],
      },
    ]);
  });
});

describe('EditRoutesPage with other destinations and targets', () => {
  it('should route a prefix list to a peering connection, without offering lists of AWS', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditRoutes();
    renderApp(vpcPaths.editRoutes(TABLE_ID));
    await user.click(await screen.findByRole('button', { name: 'Add route' }));

    // Act
    await user.click(screen.getByRole('combobox', { name: 'Route 4 destination' }));
    const listOption = await screen.findByRole('option', { name: /pl-0aaa/ });
    const awsListOption = screen.queryByRole('option', { name: /pl-0aws/ });
    await user.click(listOption);
    await user.click(screen.getByRole('button', { name: /Route 4 target type/ }));
    await user.click(await screen.findByRole('option', { name: 'Peering Connection' }));
    await user.click(screen.getByRole('button', { name: /Route 4 target (?!type)/ }));
    await user.click(await screen.findByRole('option', { name: /pcx-0a/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(awsListOption).toBeNull();
    await screen.findByText(`Updated routes for ${TABLE_ID} successfully.`);
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/routes`)).toEqual([
      {
        routes: [
          { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
          { destination: 'pl-0aaa', targetType: 'peering-connection', targetId: 'pcx-0a' },
        ],
        previousRoutes: [
          { destination: '0.0.0.0/0', targetType: 'internet-gateway', targetId: 'igw-0a' },
        ],
      },
    ]);
  });
});

describe('EditEdgeAssociationsPage', () => {
  it('should offer the gateways of the VPC and a detached one that is still associated', async () => {
    // Arrange
    const user = userEvent.setup();
    const table = routeTable({
      edgeAssociations: [
        { gatewayId: 'igw-0old', associationId: 'rtbassoc-0old', state: 'associated' },
      ],
    });
    const otherTable = routeTable({
      routeTableId: 'rtb-0edge',
      name: 'edge',
      edgeAssociations: [
        { gatewayId: 'vgw-0a', associationId: 'rtbassoc-0vgw', state: 'associated' },
      ],
    });
    const fetchMock = mockApi({
      [TABLE_API]: { body: { routeTable: table } },
      [ROUTE_TABLES_API]: { body: { routeTables: [table, otherTable] } },
      [`${TABLE_API}/targets`]: { body: { targets: TARGETS } },
      [`PUT ${TABLE_API}/edge-associations`]: { status: 204 },
    });
    renderApp(vpcPaths.editEdgeAssociations(TABLE_ID));
    const detachedGateway = await screen.findByRole('checkbox', { name: 'Select igw-0old' });
    expect(detachedGateway).toBeChecked();
    expect(screen.getByRole('row', { name: /vgw-0a/ })).toHaveTextContent('rtb-0edge | edge');

    // Act
    await user.click(detachedGateway);
    await user.click(screen.getByRole('checkbox', { name: 'Select vgw-0a' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`You have successfully updated edge associations for ${TABLE_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/edge-associations`)).toEqual([
      { gatewayIds: ['vgw-0a'], previousGatewayIds: ['igw-0old'] },
    ]);
  });
});

describe('EditRoutePropagationPage', () => {
  const GATEWAYS_API = '/api/vpc/virtual-private-gateways';
  const GATEWAY = {
    virtualPrivateGatewayId: 'vgw-0a',
    name: 'hub',
    state: 'available',
    type: 'ipsec.1',
    vpcId: routeTable().vpcId,
    attachmentState: 'attached',
    amazonSideAsn: 64512,
    tags: [],
  };

  it('should turn propagation on for the gateway of the VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [TABLE_API]: { body: { routeTable: routeTable() } },
      [GATEWAYS_API]: { body: { virtualPrivateGateways: [GATEWAY] } },
      [`PUT ${TABLE_API}/route-propagation`]: { status: 204 },
    });
    renderApp(vpcPaths.editRoutePropagation(TABLE_ID));

    // Act
    await user.click(await screen.findByRole('checkbox', { name: /Enable/ }));
    expect(screen.getByText(/it adds no route of a VPN connection/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText(`You have successfully updated route propagation for ${TABLE_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/route-propagation`)).toEqual([
      { gatewayIds: ['vgw-0a'], previousGatewayIds: [] },
    ]);
  });

  it('should keep the propagation of a gateway that left the VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [TABLE_API]: { body: { routeTable: routeTable({ propagatingGatewayIds: ['vgw-0old'] }) } },
      [GATEWAYS_API]: { body: { virtualPrivateGateways: [GATEWAY] } },
      [`PUT ${TABLE_API}/route-propagation`]: { status: 204 },
    });
    renderApp(vpcPaths.editRoutePropagation(TABLE_ID));

    // Act
    await user.click(await screen.findByRole('checkbox', { name: /vgw-0a/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`You have successfully updated route propagation for ${TABLE_ID}.`);
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/route-propagation`)).toEqual([
      { gatewayIds: ['vgw-0old', 'vgw-0a'], previousGatewayIds: ['vgw-0old'] },
    ]);
  });

  it('should say that the VPC has no gateway', async () => {
    // Arrange
    mockApi({
      [TABLE_API]: { body: { routeTable: routeTable() } },
      [GATEWAYS_API]: { body: { virtualPrivateGateways: [{ ...GATEWAY, vpcId: 'vpc-0other' }] } },
    });

    // Act
    renderApp(vpcPaths.editRoutePropagation(TABLE_ID));

    // Assert
    expect(
      await screen.findByText(/This VPC has no virtual private gateway\./),
    ).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Enable/ })).not.toBeInTheDocument();
  });
});

describe('EditSubnetAssociationsPage', () => {
  it("should preselect the table's subnets and save the new selection", async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [TABLE_API]: { body: { routeTable: routeTable() } },
      [`/api/vpc/subnets?vpcId=${VPC_ID}`]: {
        body: {
          subnets: [
            createSubnet({
              subnetId: 'subnet-0a',
              routeTableId: TABLE_ID,
              routeTableName: 'public',
            }),
            createSubnet({
              subnetId: 'subnet-0b',
              routeTableId: 'rtb-0main',
              routeTableName: null,
            }),
          ],
        },
      },
      [`PUT ${TABLE_API}/subnet-associations`]: { status: 204 },
    });
    renderApp(vpcPaths.editSubnetAssociations(TABLE_ID));
    expect(await screen.findByRole('checkbox', { name: 'Select subnet-0a' })).toBeChecked();
    expect(screen.getByRole('heading', { name: /Available subnets/ })).toHaveTextContent('(1/2)');

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'Select subnet-0b' }));
    await user.click(screen.getByRole('button', { name: 'Save associations' }));

    // Assert
    expect(
      await screen.findByText(`You have successfully updated subnet associations for ${TABLE_ID}.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/subnet-associations`)).toEqual([
      { subnetIds: ['subnet-0a', 'subnet-0b'], previousSubnetIds: ['subnet-0a'] },
    ]);
  });

  it('should remove a subnet from the selection through its token', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [TABLE_API]: { body: { routeTable: routeTable() } },
      [`/api/vpc/subnets?vpcId=${VPC_ID}`]: {
        body: { subnets: [createSubnet({ subnetId: 'subnet-0a', routeTableId: TABLE_ID })] },
      },
      [`PUT ${TABLE_API}/subnet-associations`]: { status: 204 },
    });
    renderApp(vpcPaths.editSubnetAssociations(TABLE_ID));
    const selected = await screen.findByRole('heading', { name: 'Selected subnets' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove subnet-0a' }));
    await user.click(screen.getByRole('button', { name: 'Save associations' }));

    // Assert
    expect(within(selected.closest('div') ?? document.body).queryByText('subnet-0a')).toBeNull();
    await screen.findByText(`You have successfully updated subnet associations for ${TABLE_ID}.`);
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/subnet-associations`)).toEqual([
      { subnetIds: [], previousSubnetIds: ['subnet-0a'] },
    ]);
  });
});
