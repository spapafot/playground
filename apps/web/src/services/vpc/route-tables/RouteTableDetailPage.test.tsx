import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { vpcPaths } from '../vpc-paths';
import {
  ENDPOINT_ROUTE,
  IGW_ROUTE,
  IPV6_ROUTE,
  MAIN_ID,
  MAIN_TABLE,
  ROUTE_TABLES_API,
  route,
  routeTable,
  TABLE_ID,
  VPC_ID,
} from './route-table-test-data';

const TABLE_API = `${ROUTE_TABLES_API}/${TABLE_ID}`;

describe('RouteTableDetailPage', () => {
  it('should show the routes with the captured columns and values', async () => {
    // Arrange
    mockApi({
      [TABLE_API]: {
        body: {
          routeTable: routeTable({ routes: [route(), IGW_ROUTE, IPV6_ROUTE, ENDPOINT_ROUTE] }),
        },
      },
    });

    // Act
    renderApp(vpcPaths.routeTable(TABLE_ID));

    // Assert
    const routes = await screen.findByRole('table', { name: 'Routes' });
    expect(screen.getByRole('heading', { level: 1, name: TABLE_ID })).toBeInTheDocument();
    expect(within(routes).getByText('local')).toBeInTheDocument();
    expect(within(routes).getByText('Create Route Table')).toBeInTheDocument();
    expect(within(routes).getAllByText('Create Route')).toHaveLength(3);
    expect(within(routes).getByText('Blackhole')).toBeInTheDocument();
    expect(within(routes).getByRole('link', { name: 'eni-0a' })).toHaveAttribute(
      'href',
      '/ec2/network-interfaces/eni-0a',
    );
    expect(within(routes).getByText('pl-63a5400a')).toBeInTheDocument();
    expect(within(routes).getByRole('link', { name: 'vpce-0s3' })).toHaveAttribute(
      'href',
      '/vpc/endpoints/vpce-0s3',
    );
    expect(screen.getByRole('heading', { name: /Routes/ })).toHaveTextContent('(4)');
  });

  it('should keep only the IPv6 routes and the prefix list route for IP version IPv6', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [TABLE_API]: {
        body: {
          routeTable: routeTable({ routes: [route(), IGW_ROUTE, IPV6_ROUTE, ENDPOINT_ROUTE] }),
        },
      },
    });
    renderApp(vpcPaths.routeTable(TABLE_ID));
    const routes = await screen.findByRole('table', { name: 'Routes' });

    // Act
    await user.click(screen.getByRole('button', { name: /IP version/ }));
    await user.click(await screen.findByRole('option', { name: 'IPv6' }));

    // Assert
    expect(within(routes).getByText('::/0')).toBeInTheDocument();
    expect(within(routes).getByText('pl-63a5400a')).toBeInTheDocument();
    expect(within(routes).queryByText('0.0.0.0/0')).not.toBeInTheDocument();
  });

  it('should list explicit and implicit subnets on the main table from ?tab=subnet-associations', async () => {
    // Arrange
    mockApi({ [`${ROUTE_TABLES_API}/${MAIN_ID}`]: { body: { routeTable: MAIN_TABLE } } });

    // Act
    renderApp(vpcPaths.routeTable(MAIN_ID, 'subnet-associations'));

    // Assert
    expect(await screen.findByText('Subnets without explicit associations')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Subnet associations' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('link', { name: 'subnet-0b' })).toBeInTheDocument();
    expect(screen.getByText('No subnet associations')).toBeInTheDocument();
  });

  it('should leave out the implicit subnets on a table that is not main', async () => {
    // Arrange
    mockApi({ [TABLE_API]: { body: { routeTable: routeTable() } } });

    // Act
    renderApp(vpcPaths.routeTable(TABLE_ID, 'subnet-associations'));

    // Assert
    expect(
      await screen.findByRole('heading', { name: /Explicit subnet associations/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'subnet-0a' })).toHaveLength(2);
    expect(screen.queryByText('Subnets without explicit associations')).not.toBeInTheDocument();
  });

  it('should keep the delete dialog open with the emulator reason', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [TABLE_API]: { body: { routeTable: routeTable() } },
      [`DELETE ${TABLE_API}`]: {
        status: 409,
        body: errorBody('DependencyViolation', `The routeTable '${TABLE_ID}' has dependencies`),
      },
    });
    renderApp(vpcPaths.routeTable(TABLE_ID));
    await screen.findByRole('table', { name: 'Routes' });
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete route table' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await within(dialog).findByText(`The routeTable '${TABLE_ID}' has dependencies`),
    ).toBeInTheDocument();
  });
});

describe('CreateRouteTablePage', () => {
  it('should not choose the default VPC for the user', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/ec2/network/vpcs': {
        body: {
          vpcs: [
            {
              vpcId: 'vpc-0default',
              name: null,
              cidrBlock: '172.31.0.0/16',
              isDefault: true,
              state: 'available',
            },
          ],
        },
      },
    });
    renderApp(vpcPaths.createRouteTable());
    await screen.findByPlaceholderText('my-route-table-01');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create route table' }));

    // Assert
    expect(await screen.findByText('Select a VPC.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROUTE_TABLES_API)).toHaveLength(0);
  });

  it('should create the table in the chosen VPC and open its page', async () => {
    // Arrange
    const user = userEvent.setup();
    const created = routeTable({ subnetAssociations: [], explicitSubnets: [] });
    const fetchMock = mockApi({
      '/api/ec2/network/vpcs': {
        body: {
          vpcs: [
            {
              vpcId: VPC_ID,
              name: 'app-vpc',
              cidrBlock: '10.0.0.0/16',
              isDefault: false,
              state: 'available',
            },
          ],
        },
      },
      [`POST ${ROUTE_TABLES_API}`]: { status: 201, body: { routeTable: created } },
      [TABLE_API]: { body: { routeTable: created } },
    });
    renderApp(vpcPaths.createRouteTable(VPC_ID));
    await user.type(await screen.findByPlaceholderText('my-route-table-01'), 'public');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create route table' }));

    // Assert
    expect(
      await screen.findByText(`Route table ${TABLE_ID} | public was created successfully.`),
    ).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: TABLE_ID })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROUTE_TABLES_API)).toEqual([
      { vpcId: VPC_ID, name: 'public', tags: [] },
    ]);
  });
});
