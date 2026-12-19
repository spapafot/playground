import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { FAVORITE_TABLES_STORAGE_KEY } from '../components/favorite-tables';
import { createTableSummary, TABLES_API_PATH, tableApiPath } from '../dynamodb-test-data';

const TABLES_PATH = '/dynamodb/tables';

const ordersTable = createTableSummary({ name: 'orders', indexCount: 2 });
const usersTable = createTableSummary({
  name: 'users',
  status: 'CREATING',
  partitionKey: { name: 'id', type: 'S' },
  sortKey: null,
  billingMode: 'PROVISIONED',
  readCapacity: 5,
  writeCapacity: 3,
  sizeBytes: 440_800,
  tableClass: 'STANDARD_INFREQUENT_ACCESS',
  deletionProtection: true,
  tags: { team: 'identity' },
});

function getRowOf(tableName: string): HTMLElement {
  const row = screen.getByRole('link', { name: tableName }).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${tableName}`);
  }
  return row;
}

describe('TablesListPage', () => {
  describe('when the emulator has tables', () => {
    it('should render a row per table with keys, status, capacity and size', async () => {
      // Arrange
      mockApi({ [TABLES_API_PATH]: { body: { tables: [ordersTable, usersTable] } } });

      // Act
      renderApp(TABLES_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'orders' })).toBeInTheDocument();
      const ordersRow = within(getRowOf('orders'));
      expect(ordersRow.getByText('Active')).toBeInTheDocument();
      expect(ordersRow.getByText('pk (S)')).toBeInTheDocument();
      expect(ordersRow.getByText('sk (N)')).toBeInTheDocument();
      expect(ordersRow.getAllByText('On-demand')).toHaveLength(2);
      expect(ordersRow.getByText('403 bytes')).toBeInTheDocument();
      expect(ordersRow.getByText('Standard')).toBeInTheDocument();
      const usersRow = within(getRowOf('users'));
      expect(usersRow.getByText('Creating')).toBeInTheDocument();
      expect(usersRow.getByText('-')).toBeInTheDocument();
      expect(usersRow.getByText('Provisioned (5)')).toBeInTheDocument();
      expect(usersRow.getByText('Provisioned (3)')).toBeInTheDocument();
      expect(usersRow.getByText('440.8 kilobytes')).toBeInTheDocument();
      expect(usersRow.getByText('Standard-IA')).toBeInTheDocument();
      expect(usersRow.getByText('On')).toBeInTheDocument();
    });

    it('should show only the tables with the chosen tag key', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [TABLES_API_PATH]: { body: { tables: [ordersTable, usersTable] } } });
      renderApp(TABLES_PATH);
      await screen.findByRole('link', { name: 'orders' });

      // Act
      await user.click(screen.getByRole('button', { name: /Filter by tag Any tag key/ }));
      await user.click(await screen.findByRole('option', { name: 'team' }));

      // Assert
      expect(screen.getByRole('link', { name: 'users' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'orders' })).not.toBeInTheDocument();
    });
  });

  describe('when the emulator has no tables', () => {
    it('should show the empty state with a create button', async () => {
      // Arrange
      mockApi({ [TABLES_API_PATH]: { body: { tables: [] } } });

      // Act
      renderApp(TABLES_PATH);

      // Assert
      expect(await screen.findByText('No tables')).toBeInTheDocument();
      expect(screen.getByText("You don't have any tables in this Region.")).toBeInTheDocument();
    });
  });

  describe('when the tables cannot be loaded', () => {
    it('should show the error with a retry button that reloads the list', async () => {
      // Arrange
      const user = userEvent.setup();
      let callCount = 0;
      const fetchMock = mockApi({
        [TABLES_API_PATH]: () => {
          callCount += 1;
          return callCount === 1
            ? { status: 500, body: errorBody('InternalError', 'The emulator failed.') }
            : { body: { tables: [ordersTable] } };
        },
      });
      renderApp(TABLES_PATH);
      expect(await screen.findByText('Failed to load tables')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Retry' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'orders' })).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'GET', TABLES_API_PATH)).toHaveLength(2);
    });
  });

  describe('actions', () => {
    it('should enable Actions items only when exactly one table is selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [TABLES_API_PATH]: { body: { tables: [ordersTable, usersTable] } } });
      renderApp(TABLES_PATH);
      const deleteButton = await screen.findByRole('button', { name: 'Delete' });
      expect(deleteButton).toBeDisabled();

      // Act
      await user.click(await screen.findByRole('checkbox', { name: 'Select orders' }));
      await user.click(screen.getByRole('checkbox', { name: 'Select users' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      expect(deleteButton).toBeEnabled();
      expect(await screen.findByRole('menuitem', { name: 'Edit capacity' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should delete the selected table after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [`GET ${TABLES_API_PATH}`]: { body: { tables: [ordersTable, usersTable] } },
        [`DELETE ${tableApiPath('orders')}`]: { status: 204 },
      });
      renderApp(TABLES_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select orders' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete table' }));
      expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();

      // Act
      await user.type(dialog.getByPlaceholderText('confirm'), 'confirm');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Deleting the orders table.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', tableApiPath('orders'))).toHaveLength(1);
    });

    it('should block deleting a table with deletion protection', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [TABLES_API_PATH]: { body: { tables: [ordersTable, usersTable] } },
      });
      renderApp(TABLES_PATH);
      await user.click(await screen.findByRole('checkbox', { name: 'Select users' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));

      // Assert
      const dialog = within(await screen.findByRole('dialog', { name: 'Delete table' }));
      expect(
        dialog.getByText(
          'Deletion protection is turned on for users. Turn it off before deleting the table.',
        ),
      ).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();
      expect(getRequestBodies(fetchMock, 'DELETE', tableApiPath('users'))).toHaveLength(0);
    });

    it('should open the create table form', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [TABLES_API_PATH]: { body: { tables: [ordersTable] } } });
      renderApp(TABLES_PATH);
      await screen.findByRole('link', { name: 'orders' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Create table' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Create table' }),
      ).toBeInTheDocument();
    });

    it('should open Import from S3 from the create menu', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [TABLES_API_PATH]: { body: { tables: [ordersTable] } },
        'GET /api/kms/keys?manager=customer': { body: { keys: [] } },
        'GET /api/dynamodb/s3-buckets': { body: { buckets: [] } },
      });
      renderApp(TABLES_PATH);
      await screen.findByRole('link', { name: 'orders' });

      // Act
      await user.click(screen.getByRole('button', { name: 'More create options' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Import from S3' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Import from S3' }),
      ).toBeInTheDocument();
    });
  });

  describe('favorites', () => {
    it('should star a table and keep the star in this browser', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [TABLES_API_PATH]: { body: { tables: [ordersTable, usersTable] } } });
      renderApp(TABLES_PATH);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Add orders to favorites' }));

      // Assert
      expect(
        await screen.findByRole('button', { name: 'Remove orders from favorites' }),
      ).toBeInTheDocument();
      expect(window.localStorage.getItem(FAVORITE_TABLES_STORAGE_KEY)).toBe('["orders"]');
    });

    it('should ignore a stored value that is not a list of names', async () => {
      // Arrange
      window.localStorage.setItem(FAVORITE_TABLES_STORAGE_KEY, '{"orders": true}');
      mockApi({ [TABLES_API_PATH]: { body: { tables: [ordersTable] } } });

      // Act
      renderApp(TABLES_PATH);

      // Assert
      expect(
        await screen.findByRole('button', { name: 'Add orders to favorites' }),
      ).toBeInTheDocument();
    });
  });
});
