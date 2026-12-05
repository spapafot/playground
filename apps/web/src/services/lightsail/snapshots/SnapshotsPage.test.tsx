import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { testDatabaseSnapshot } from '../databases/databases-test-data';
import { testInstanceSnapshot } from '../instances/instances-test-data';
import { catalogRoutes } from '../lightsail-test-data';
import { testDiskSnapshot } from '../storage/storage-test-data';
import { testExportRecord } from './snapshots-test-data';

const PAGE = '/lightsail/snapshots';
const INSTANCE_SNAPSHOTS_API = '/api/lightsail/instance-snapshots';
const DISK_SNAPSHOTS_API = '/api/lightsail/disk-snapshots';
const DATABASE_SNAPSHOTS_API = '/api/lightsail/database-snapshots';

function snapshotRoutes(
  instanceSnapshots: unknown[] = [],
  diskSnapshots: unknown[] = [],
  databaseSnapshots: unknown[] = [],
) {
  return {
    ...catalogRoutes,
    [INSTANCE_SNAPSHOTS_API]: { body: { instanceSnapshots } },
    [DISK_SNAPSHOTS_API]: { body: { snapshots: diskSnapshots } },
    [DATABASE_SNAPSHOTS_API]: { body: { snapshots: databaseSnapshots } },
  };
}

describe('SnapshotsPage', () => {
  it('should show the captured empty state without snapshots', async () => {
    // Arrange
    mockApi(snapshotRoutes());

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('heading', { name: 'You have no snapshots' })).toBeVisible();
    expect(screen.getByText('A snapshot is a backup of a Lightsail instance.')).toBeVisible();
    expect(
      screen.getByText(
        'You can create them from the Snapshots tab in an instance management page.',
      ),
    ).toBeVisible();
  });

  it('should group each type of snapshot by the resource it was taken of', async () => {
    // Arrange
    mockApi(
      snapshotRoutes(
        [
          testInstanceSnapshot(),
          testInstanceSnapshot({ name: 'lc-ls-snap-2', state: 'pending', sizeInGb: null }),
        ],
        [testDiskSnapshot()],
        [testDatabaseSnapshot()],
      ),
    );

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('heading', { name: /Instance snapshots/ })).toBeVisible();
    const instanceGroup = screen.getByRole('region', { name: 'Snapshots of lc-ls-web-1' });
    expect(within(instanceGroup).getByRole('link', { name: 'lc-ls-web-1' })).toHaveAttribute(
      'href',
      '/lightsail/instances/lc-ls-web-1',
    );
    expect(within(instanceGroup).getByText('lc-ls-snap')).toBeVisible();
    expect(within(instanceGroup).getByText('Pending')).toBeVisible();
    expect(within(instanceGroup).getByText('40 GB')).toBeVisible();
    const diskGroup = screen.getByRole('region', { name: 'Snapshots of lc-ls-disk-1' });
    expect(within(diskGroup).getByText('lc-ls-disk-1-snap')).toBeVisible();
    expect(within(diskGroup).getByText('Completed')).toBeVisible();
    expect(screen.getByRole('heading', { name: /Database snapshots/ })).toBeVisible();
    expect(screen.getByRole('region', { name: 'Snapshots of lc-ls-db-1' })).toBeVisible();
  });

  it('should filter the snapshots and clear the filter', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(snapshotRoutes([testInstanceSnapshot()], [testDiskSnapshot()]));
    renderApp(PAGE);
    const filter = await screen.findByRole('searchbox', {
      name: 'Filter by name, location, tag, or type',
    });

    // Act
    await user.type(filter, 'disk snapshot');

    // Assert
    expect(await screen.findByText('lc-ls-disk-1-snap')).toBeVisible();
    expect(screen.queryByText('lc-ls-snap')).not.toBeInTheDocument();

    // Act
    await user.clear(filter);
    await user.type(filter, 'nothing-like-this');
    await user.click(await screen.findByRole('button', { name: 'Clear filter' }));

    // Assert
    expect(await screen.findByText('lc-ls-snap')).toBeVisible();
  });

  it('should open the create form of a new instance from an instance snapshot', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(snapshotRoutes([testInstanceSnapshot()]));
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions for lc-ls-snap' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Create new instance' }));

    // Assert: the form reads the snapshot it was opened with (?snapshot=lc-ls-snap)
    expect((await screen.findAllByText('Create an instance')).length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(
        getRequestBodies(fetchMock, 'GET', `${INSTANCE_SNAPSHOTS_API}/lc-ls-snap`),
      ).toHaveLength(1),
    );
  });

  it('should offer no export for database snapshots and none before a snapshot is ready', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      snapshotRoutes([testInstanceSnapshot({ state: 'pending' })], [], [testDatabaseSnapshot()]),
    );
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions for lc-ls-db-1-snap' }));

    // Assert
    expect(await screen.findByRole('menuitem', { name: 'Create new database' })).toBeVisible();
    expect(
      screen.queryByRole('menuitem', { name: /Export to Amazon EC2/ }),
    ).not.toBeInTheDocument();

    // Act
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Actions for lc-ls-snap' }));

    // Assert
    expect(await screen.findByRole('menuitem', { name: /Export to Amazon EC2/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should export a disk snapshot after the warning that the record stays', async () => {
    // Arrange
    const user = userEvent.setup();
    const exportApi = '/api/lightsail/snapshots/lc-ls-disk-1-snap/export';
    const fetchMock = mockApi({
      ...snapshotRoutes([], [testDiskSnapshot()]),
      [`POST ${exportApi}`]: { status: 201, body: { exportRecord: testExportRecord() } },
    });
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions for lc-ls-disk-1-snap' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Export to Amazon EC2' }));
    const dialog = await screen.findByRole('dialog');

    // Assert
    expect(within(dialog).getByText(/The export record cannot be deleted/)).toBeVisible();
    expect(within(dialog).getByText(/as an EBS volume/)).toBeVisible();

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Export' }));

    // Assert
    expect(
      await screen.findByText('Exporting lc-ls-disk-1-snap to Amazon EC2.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', exportApi)).toHaveLength(1);
  });

  it('should delete a database snapshot with the database API', async () => {
    // Arrange
    const user = userEvent.setup();
    const deleteApi = `${DATABASE_SNAPSHOTS_API}/lc-ls-db-1-snap`;
    const fetchMock = mockApi({
      ...snapshotRoutes([], [], [testDatabaseSnapshot()]),
      [`DELETE ${deleteApi}`]: { status: 204 },
    });
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions for lc-ls-db-1-snap' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );

    // Assert
    expect(await screen.findByText('Deleted the snapshot lc-ls-db-1-snap.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', deleteApi)).toHaveLength(1);
  });

  it('should show an error alert when a snapshot list fails', async () => {
    mockApi({
      ...snapshotRoutes(),
      [DISK_SNAPSHOTS_API]: { status: 500, body: errorBody('InternalError', 'Boom') },
    });

    renderApp(PAGE);

    expect(await screen.findByText('Failed to load disk snapshots')).toBeVisible();
  });
});
