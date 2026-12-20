import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createBackup,
  createTableDetail,
  createTableSummary,
  TABLES_API_PATH,
  tableApiPath,
} from '../dynamodb-test-data';

const BACKUPS_API_PATH = '/api/dynamodb/backups';
const nightly = createBackup('nightly');
const NIGHTLY_API_PATH = `${BACKUPS_API_PATH}/${encodeURIComponent(nightly.arn)}`;

function mockBackups(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${TABLES_API_PATH}`]: { body: { tables: [createTableSummary()] } },
    [`GET ${BACKUPS_API_PATH}`]: { body: { backups: [nightly] } },
    ...extraRoutes,
  });
}

describe('Backups', () => {
  it('should list the backups of every table', async () => {
    // Arrange
    mockBackups();

    // Act
    renderApp('/dynamodb/backups');

    // Assert
    expect(await screen.findByRole('radio', { name: 'Select nightly' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'orders' })).toHaveAttribute(
      'href',
      '/dynamodb/tables/orders',
    );
  });

  it('should delete the selected backup after confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBackups({ [`DELETE ${NIGHTLY_API_PATH}`]: { status: 204 } });
    renderApp('/dynamodb/backups');
    await user.click(await screen.findByRole('radio', { name: 'Select nightly' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete backup' });

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Backup nightly was deleted.')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input) === NIGHTLY_API_PATH &&
          (init as RequestInit | undefined)?.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('should create a backup of the chosen table', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBackups({
      [`POST ${BACKUPS_API_PATH}`]: { status: 201, body: { backup: nightly } },
    });
    renderApp('/dynamodb/backups/create');
    await user.click(await screen.findByRole('button', { name: /Source table/ }));
    await user.click(await screen.findByRole('option', { name: 'orders' }));
    await user.type(screen.getByRole('textbox', { name: 'Backup name' }), 'nightly');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create backup' }));

    // Assert
    expect(await screen.findByText('Creating the backup nightly of orders.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', BACKUPS_API_PATH)).toEqual([
      { tableName: 'orders', backupName: 'nightly' },
    ]);
  });

  it('should refuse a backup name with spaces', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBackups();
    renderApp('/dynamodb/backups/create?table=orders');
    await user.type(await screen.findByRole('textbox', { name: 'Backup name' }), 'my backup');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create backup' }));

    // Assert
    expect(await screen.findAllByText(/containing only letters, numbers/)).not.toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', BACKUPS_API_PATH)).toEqual([]);
  });

  it('should restore a backup to a new table', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBackups({
      [`GET ${NIGHTLY_API_PATH}`]: {
        body: {
          backup: {
            ...nightly,
            itemCount: 2,
            billingMode: 'PAY_PER_REQUEST',
            partitionKey: 'pk',
            sortKey: 'sk',
            globalIndexNames: [],
            localIndexNames: [],
          },
        },
      },
      [`POST ${NIGHTLY_API_PATH}/restore`]: { status: 201, body: { name: 'orders-copy' } },
    });
    renderApp(`/dynamodb/backups/${encodeURIComponent(nightly.arn)}/restore`);
    await user.type(
      await screen.findByRole('textbox', { name: 'Name of restored table' }),
      'orders-copy',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Restore' }));

    // Assert
    expect(await screen.findByText(/Restoring to the new table orders-copy/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${NIGHTLY_API_PATH}/restore`)).toEqual([
      { targetTableName: 'orders-copy', includeIndexes: true, encryption: { type: 'AWS_OWNED' } },
    ]);
  });

  it('should show a taken table name on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    const table = createTableDetail({
      pointInTimeRecovery: {
        enabled: true,
        recoveryPeriodInDays: 35,
        earliestRestorableTime: '2026-12-01T08:00:00.000Z',
        latestRestorableTime: '2026-12-19T08:00:00.000Z',
      },
    });
    mockBackups({
      [`GET ${tableApiPath('orders')}`]: { body: { table } },
      [`POST ${tableApiPath('orders')}/restore`]: {
        status: 409,
        body: errorBody('CONFLICT', 'Table already exists: orders'),
      },
    });
    renderApp('/dynamodb/tables/orders/restore');
    await user.type(
      await screen.findByRole('textbox', { name: 'Name of restored table' }),
      'orders',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Restore' }));

    // Assert
    expect(
      await screen.findByText('A table named orders already exists. Enter another name.'),
    ).toBeInTheDocument();
  });

  it('should show the restore window in UTC, like the time it asks for', async () => {
    // Arrange
    const table = createTableDetail({
      pointInTimeRecovery: {
        enabled: true,
        recoveryPeriodInDays: 35,
        earliestRestorableTime: '2026-12-01T08:00:00.000Z',
        latestRestorableTime: '2026-12-19T23:30:00.000Z',
      },
    });
    mockBackups({ [`GET ${tableApiPath('orders')}`]: { body: { table } } });

    // Act
    renderApp('/dynamodb/tables/orders/restore');

    // Assert
    expect(
      await screen.findByText(
        'Earliest restorable time: December 1, 2026, 08:00:00 (UTC). Latest restorable time: December 19, 2026, 23:30:00 (UTC).',
      ),
    ).toBeInTheDocument();
  });

  it('should show a malformed backup ARN in the URL as not found', async () => {
    // Arrange
    const fetchMock = mockBackups({
      [`GET ${BACKUPS_API_PATH}/not-an-arn`]: {
        status: 400,
        body: errorBody('ValidationException', 'Invalid Backup ARN'),
      },
    });

    // Act
    renderApp('/dynamodb/backups/not-an-arn/restore');

    // Assert
    expect(await screen.findByText('Backup not found')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('not-an-arn'))).toBe(false);
  });
});
