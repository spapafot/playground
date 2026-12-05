import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createAuroraCluster, createInstance } from '../databases/databases-test-data';
import { API, createSnapshot } from './backups-test-data';

const PAGE = '/rds/snapshots/create';

function mockDatabases() {
  const { cluster, writer } = createAuroraCluster('lc-apg');
  return mockApi({
    [API.instances]: {
      body: {
        instances: [
          createInstance('lc-pg'),
          createInstance('lc-stopped', { status: 'stopped' }),
          writer,
        ],
      },
    },
    [API.clusters]: { body: { clusters: [cluster] } },
    [`POST ${API.instanceSnapshots}`]: {
      status: 201,
      body: { snapshot: createSnapshot('instance', 'lc-new', { status: 'creating' }) },
    },
    [`POST ${API.clusterSnapshots}`]: {
      status: 201,
      body: { snapshot: createSnapshot('cluster', 'lc-new', { status: 'creating' }) },
    },
    [API.instanceSnapshots]: { body: { snapshots: [] } },
    [API.clusterSnapshots]: { body: { snapshots: [] } },
  });
}

describe('TakeSnapshotPage', () => {
  it('should take a snapshot of the instance the link preselected', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDatabases();
    renderApp(`${PAGE}?instance=lc-pg`);
    await screen.findByRole('heading', { level: 1, name: 'Take DB Snapshot' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^DB instance/ })).toHaveTextContent('lc-pg'),
    );

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Snapshot name' }), 'lc-new');
    await user.click(screen.getByRole('button', { name: 'Take snapshot' }));

    // Assert
    expect(
      await screen.findByText('Successfully started creating snapshot lc-new.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.instanceSnapshots)).toEqual([
      { snapshotId: 'lc-new', instanceId: 'lc-pg' },
    ]);
    expect(
      await screen.findByRole('heading', { level: 2, name: /Manual snapshots/ }),
    ).toBeVisible();
  });

  it('should offer only available standalone instances', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDatabases();
    renderApp(PAGE);
    await screen.findByText('To take a DB Snapshot, choose a database and name your DB Snapshot.');

    // Act
    await user.click(await screen.findByRole('button', { name: /^DB instance/ }));

    // Assert
    expect(await screen.findByRole('option', { name: /lc-pg/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /lc-stopped/ })).toBeNull();
    expect(screen.queryByRole('option', { name: /lc-apg-1/ })).toBeNull();
  });

  it('should take a cluster snapshot from the cluster link', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDatabases();
    renderApp(`${PAGE}?cluster=lc-apg`);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^DB cluster/ })).toHaveTextContent('lc-apg'),
    );
    expect(screen.getByRole('radio', { name: 'DB cluster' })).toBeChecked();

    // Act
    await user.type(screen.getByRole('textbox', { name: 'Snapshot name' }), 'lc-new');
    await user.click(screen.getByRole('button', { name: 'Take snapshot' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', API.clusterSnapshots)).toEqual([
        { snapshotId: 'lc-new', clusterId: 'lc-apg' },
      ]),
    );
  });

  it('should refuse a missing database and a bad name', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDatabases();
    renderApp(PAGE);
    await screen.findByRole('button', { name: /^DB instance/ });
    await user.type(screen.getByRole('textbox', { name: 'Snapshot name' }), 'bad--name');

    // Act
    await user.click(screen.getByRole('button', { name: 'Take snapshot' }));

    // Assert
    expect(screen.getByText('Choose a DB instance.')).toBeInTheDocument();
    expect(
      screen.getByText('The snapshot name does not meet the constraints.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.instanceSnapshots)).toHaveLength(0);
  });

  it('should show only the console message when there is no database at all', async () => {
    // Arrange
    mockApi({
      [API.instances]: { body: { instances: [] } },
      [API.clusters]: { body: { clusters: [] } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(
      await screen.findByText("You don't appear to have any available DB Instances."),
    ).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'DB cluster' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Snapshot name' })).toBeNull();
  });

  it('should offer the cluster type when only a cluster is available', async () => {
    // Arrange
    const user = userEvent.setup();
    const { cluster } = createAuroraCluster('lc-apg');
    mockApi({
      [API.instances]: { body: { instances: [] } },
      [API.clusters]: { body: { clusters: [cluster] } },
    });
    renderApp(PAGE);
    expect(
      await screen.findByText("You don't appear to have any available DB Instances."),
    ).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: 'DB cluster' }));

    // Assert
    expect(await screen.findByRole('button', { name: /^DB cluster/ })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Snapshot name' })).toBeInTheDocument();
  });
});
