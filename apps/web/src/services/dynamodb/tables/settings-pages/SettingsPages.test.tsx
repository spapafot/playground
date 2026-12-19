import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  createGlobalIndex,
  createTableDetail,
  createTableSummary,
  TABLES_API_PATH,
  tableApiPath,
} from '../../dynamodb-test-data';
import type { TableDetail } from '../../dynamodb-types';

const TABLE_API_PATH = tableApiPath('orders');

function mockTable(table: TableDetail = createTableDetail()) {
  return mockApi({
    [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary(table)] } },
    [`GET ${TABLE_API_PATH}`]: { body: { table } },
    [`PATCH ${TABLE_API_PATH}`]: { status: 204 },
    [`PUT ${TABLE_API_PATH}/pitr`]: { status: 204 },
  });
}

describe('Table settings pages', () => {
  describe('Edit point-in-time recovery settings', () => {
    it('should turn on PITR with the recovery period', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable();
      renderApp('/dynamodb/tables/orders/edit-pitr');
      await user.click(
        await screen.findByRole('checkbox', { name: 'Turn on point-in-time recovery' }),
      );
      const period = screen.getByRole('spinbutton', { name: 'Backup recovery period in days' });
      await user.clear(period);
      await user.type(period, '7');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('Point-in-time recovery for orders is on.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API_PATH}/pitr`)).toEqual([
        { enabled: true, recoveryPeriodInDays: 7 },
      ]);
    });

    it('should refuse a recovery period over 35 days', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable();
      renderApp('/dynamodb/tables/orders/edit-pitr');
      await user.click(
        await screen.findByRole('checkbox', { name: 'Turn on point-in-time recovery' }),
      );
      const period = screen.getByRole('spinbutton', { name: 'Backup recovery period in days' });
      await user.clear(period);
      await user.type(period, '36');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('Enter a whole number of days from 1 to 35.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', `${TABLE_API_PATH}/pitr`)).toEqual([]);
    });
  });

  describe('Manage encryption', () => {
    it('should switch the table to the AWS managed key', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable();
      renderApp('/dynamodb/tables/orders/manage-encryption');

      // Act
      await user.click(await screen.findByRole('radio', { name: /AWS managed key/ }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('The encryption of orders was updated.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([
        { encryption: { type: 'AWS_MANAGED' } },
      ]);
    });

    it('should ask for a key when customer managed is chosen without one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable();
      renderApp('/dynamodb/tables/orders/manage-encryption');

      // Act
      await user.click(
        await screen.findByRole('radio', {
          name: /Stored in your account, and owned and managed by you/,
        }),
      );
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('Choose an AWS KMS key or enter its ARN or alias.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([]);
    });
  });

  describe('Update table class', () => {
    it('should send the new table class', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable();
      renderApp('/dynamodb/tables/orders/update-table-class');

      // Act
      await user.click(await screen.findByRole('radio', { name: /DynamoDB Standard-IA/ }));
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('The table class of orders is changing to DynamoDB Standard-IA.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([
        { tableClass: 'STANDARD_INFREQUENT_ACCESS' },
      ]);
    });
  });

  describe('Edit warm throughput', () => {
    it('should refuse a value below the current warm throughput', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable();
      renderApp('/dynamodb/tables/orders/edit-warm-throughput');
      const read = await screen.findByRole('spinbutton', { name: 'Read units per second' });
      await user.clear(read);
      await user.type(read, '100');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('Warm throughput can only be increased. Enter 12,000 or more.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([]);
    });

    it('should send an increased warm throughput', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable();
      renderApp('/dynamodb/tables/orders/edit-warm-throughput');
      const write = await screen.findByRole('spinbutton', { name: 'Write units per second' });
      await user.clear(write);
      await user.type(write, '5000');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('The warm throughput of orders is being increased.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([
        { warmThroughput: { readUnitsPerSecond: 12000, writeUnitsPerSecond: 5000 } },
      ]);
    });

    it('should send only the global index whose warm throughput was increased', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable(
        createTableDetail({
          indexes: [createGlobalIndex(), createGlobalIndex({ name: 'by-status' })],
        }),
      );
      renderApp('/dynamodb/tables/orders/edit-warm-throughput');
      const read = await screen.findByRole('spinbutton', {
        name: 'Read units per second of by-status',
      });
      await user.clear(read);
      await user.type(read, '15000');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('The warm throughput of orders is being increased.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([
        {
          indexWarmThroughput: [
            { indexName: 'by-status', readUnitsPerSecond: 15000, writeUnitsPerSecond: 4000 },
          ],
        },
      ]);
    });

    it('should refuse a global index value below its current warm throughput', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockTable(createTableDetail({ indexes: [createGlobalIndex()] }));
      renderApp('/dynamodb/tables/orders/edit-warm-throughput');
      const write = await screen.findByRole('spinbutton', {
        name: 'Write units per second of by-customer',
      });
      await user.clear(write);
      await user.type(write, '10');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(
        await screen.findByText('Warm throughput can only be increased. Enter 4,000 or more.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', TABLE_API_PATH)).toEqual([]);
    });
  });

  it('should show not found for a missing table', async () => {
    // Arrange
    mockApi({
      [`GET ${TABLES_API_PATH}`]: { body: { tables: [] } },
    });

    // Act
    renderApp('/dynamodb/tables/missing/edit-pitr');

    // Assert
    expect(await screen.findByText('Table not found')).toBeInTheDocument();
  });
});
