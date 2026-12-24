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
import { vpcPaths } from '../vpc-paths';
import {
  MAIN_ID,
  MAIN_TABLE,
  ROUTE_TABLES_API,
  routeTable,
  TABLE_ID,
} from './route-table-test-data';

const THREE_SUBNETS = routeTable({
  routeTableId: 'rtb-0three',
  name: null,
  subnetAssociations: ['a', 'b', 'c'].map((letter) => ({
    subnetId: `subnet-0${letter}`,
    associationId: `rtbassoc-0${letter}`,
  })),
});

function rowOf(routeTableId: string): HTMLElement {
  const row = screen.getByRole('link', { name: routeTableId }).closest('tr');
  if (!row) throw new Error(`No row for ${routeTableId}`);
  return row;
}

describe('RouteTableListPage', () => {
  it('should show the explicit associations, the main flag and the VPC', async () => {
    // Arrange
    mockApi({
      [ROUTE_TABLES_API]: { body: { routeTables: [MAIN_TABLE, routeTable(), THREE_SUBNETS] } },
    });

    // Act
    renderApp(vpcPaths.routeTables);

    // Assert
    await screen.findByRole('link', { name: MAIN_ID });
    const main = within(rowOf(MAIN_ID));
    expect(main.getByText('Yes')).toBeInTheDocument();
    // Name, explicit subnet associations and edge associations
    expect(main.getAllByText('-')).toHaveLength(3);
    const custom = within(rowOf(TABLE_ID));
    expect(custom.getByText('subnet-0a')).toBeInTheDocument();
    expect(custom.getByText('No')).toBeInTheDocument();
    expect(custom.getByRole('link', { name: 'vpc-0app | app-vpc' })).toHaveAttribute(
      'href',
      '/vpc/vpcs/vpc-0app',
    );
    expect(within(rowOf('rtb-0three')).getByText('3 subnets')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Route tables/ })).toHaveTextContent(
      '(3)',
    );
    expect(screen.getByPlaceholderText('Find route tables by attribute or tag')).toBeVisible();
  });

  it('should disable Set main route table and Delete for the main table', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [ROUTE_TABLES_API]: { body: { routeTables: [MAIN_TABLE] } } });
    renderApp(vpcPaths.routeTables);
    await user.click(await screen.findByRole('radio', { name: `Select ${MAIN_ID}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(screen.getByRole('menuitem', { name: /Set main route table/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('menuitem', { name: /Delete route table/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should set the selected table as main after the confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [ROUTE_TABLES_API]: { body: { routeTables: [MAIN_TABLE, routeTable()] } },
      [`POST ${ROUTE_TABLES_API}/${TABLE_ID}/main`]: { status: 204 },
    });
    renderApp(vpcPaths.routeTables);
    await user.click(await screen.findByRole('radio', { name: `Select ${TABLE_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Set main route table' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText(/as the main route table for VPC vpc-0app\?/),
    ).toBeInTheDocument();

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'OK' }));

    // Assert
    expect(
      await screen.findByText(`${TABLE_ID} is now the main route table for vpc-0app.`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', `${ROUTE_TABLES_API}/${TABLE_ID}/main`),
    ).toHaveLength(1);
  });

  it('should show in the dialog why a table was not set as main', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = `The route table ${TABLE_ID} does not exist.`;
    mockApi({
      [ROUTE_TABLES_API]: { body: { routeTables: [MAIN_TABLE, routeTable()] } },
      [`POST ${ROUTE_TABLES_API}/${TABLE_ID}/main`]: {
        status: 404,
        body: errorBody('InvalidRouteTableID.NotFound', message),
      },
    });
    renderApp(vpcPaths.routeTables);
    await user.click(await screen.findByRole('radio', { name: `Select ${TABLE_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Set main route table' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Set main route table' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'OK' }));

    // Assert
    expect(await dialog.findByText('Failed to set the main route table')).toBeInTheDocument();
    expect(dialog.getByText(message)).toBeInTheDocument();
    expect(screen.getAllByText(message)).toHaveLength(1);
  });

  it('should delete a table and keep the message after its row is gone', async () => {
    // Arrange
    const user = userEvent.setup();
    let routeTables = [routeTable()];
    mockApi({
      '/api/services': lateRoute({ body: { services: [] } }),
      [ROUTE_TABLES_API]: () => ({ body: { routeTables } }),
      [`DELETE ${ROUTE_TABLES_API}/${TABLE_ID}`]: () => {
        routeTables = [];
        return { status: 204 };
      },
    });
    renderApp(vpcPaths.routeTables);
    await user.click(await screen.findByRole('radio', { name: `Select ${TABLE_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete route table' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Successfully deleted route table ${TABLE_ID}`),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('should show the routes of the selected table in the split panel', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [ROUTE_TABLES_API]: { body: { routeTables: [routeTable()] } } });
    renderApp(vpcPaths.routeTables);

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${TABLE_ID}` }));

    // Assert
    expect(await screen.findByText(`${TABLE_ID} / public`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'igw-0a' })).toHaveAttribute(
      'href',
      '/vpc/internet-gateways/igw-0a',
    );
  });
});
