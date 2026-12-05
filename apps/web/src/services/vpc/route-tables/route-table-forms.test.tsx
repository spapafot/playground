import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createSubnet } from '../subnets/subnet-test-data';
import { vpcPaths } from '../vpc-paths';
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
    [`${TABLE_API}/targets`]: { body: TARGETS },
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
    expect(screen.getAllByRole('textbox', { name: /destination/ })).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: 'Route 2 destination' })).toHaveValue('0.0.0.0/0');
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(1);
  });

  it('should add a route to an instance and save the editable routes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditRoutes();
    renderApp(vpcPaths.editRoutes(TABLE_ID));
    await screen.findByRole('textbox', { name: 'Route 2 destination' });
    await user.click(screen.getByRole('button', { name: 'Add route' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Route 4 destination' }), {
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
      },
    ]);
  });

  it('should refuse a destination another route already uses, the local one included', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockEditRoutes();
    renderApp(vpcPaths.editRoutes(TABLE_ID));
    await screen.findByRole('textbox', { name: 'Route 2 destination' });
    await user.click(screen.getByRole('button', { name: 'Add route' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Route 4 destination' }), {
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
    await screen.findByRole('textbox', { name: 'Route 2 destination' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`Updated routes for ${TABLE_ID} successfully.`);
    expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API}/routes`)).toEqual([{ routes: [] }]);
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
      { subnetIds: ['subnet-0a', 'subnet-0b'] },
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
      { subnetIds: [] },
    ]);
  });
});
