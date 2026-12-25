import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  createTableDetail,
  createTableSummary,
  TABLES_API_PATH,
  tableApiPath,
} from '../../dynamodb-test-data';
import type { TableDetail } from '../../dynamodb-types';

const EDIT_CAPACITY_PATH = '/dynamodb/tables/orders/edit-capacity';
const TABLE_API_PATH = tableApiPath('orders');

function mockTableApi(table: TableDetail) {
  return mockApi({
    [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary(table)] } },
    [`GET ${TABLE_API_PATH}`]: { body: { table } },
    [`PATCH ${TABLE_API_PATH}`]: { status: 204 },
  });
}

describe('EditCapacityPage', () => {
  it('should switch an on-demand table to provisioned capacity', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTableApi(createTableDetail({ name: 'orders' }));
    renderApp(EDIT_CAPACITY_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Edit read/write capacity' });

    // Act
    await user.click(screen.getByRole('radio', { name: /^Provisioned/ }));
    const writeInput = screen.getByRole('spinbutton', { name: 'Write capacity units' });
    await user.clear(writeInput);
    await user.type(writeInput, '8');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(
      await screen.findByText('The read/write capacity settings of orders were updated.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([
      { billingMode: 'PROVISIONED', readCapacity: 5, writeCapacity: 8 },
    ]);
  });

  it('should send only the billing mode when switching to on-demand', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTableApi(
      createTableDetail({
        name: 'orders',
        billingMode: 'PROVISIONED',
        readCapacity: 3,
        writeCapacity: 4,
      }),
    );
    renderApp(EDIT_CAPACITY_PATH);
    expect(await screen.findByRole('spinbutton', { name: 'Read capacity units' })).toHaveValue(3);

    // Act
    await user.click(screen.getByRole('radio', { name: /^On-demand/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('The read/write capacity settings of orders were updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([
      { billingMode: 'PAY_PER_REQUEST' },
    ]);
  });

  it('should send only the units that the user changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTableApi(
      createTableDetail({
        name: 'orders',
        billingMode: 'PROVISIONED',
        readCapacity: 3,
        writeCapacity: 4,
      }),
    );
    renderApp(EDIT_CAPACITY_PATH);
    const readInput = await screen.findByRole('spinbutton', { name: 'Read capacity units' });

    // Act
    await user.clear(readInput);
    await user.type(readInput, '9');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText('The read/write capacity settings of orders were updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([{ readCapacity: 9 }]);
  });

  it('should return to the table without a request when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTableApi(createTableDetail({ name: 'orders' }));
    renderApp(EDIT_CAPACITY_PATH);
    await screen.findByRole('heading', { level: 1, name: 'Edit read/write capacity' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'orders' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toHaveLength(0);
  });
});
