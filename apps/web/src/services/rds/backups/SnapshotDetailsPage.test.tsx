import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { createInstance } from '../databases/databases-test-data';
import { API, createSnapshot } from './backups-test-data';

describe('SnapshotDetailsPage', () => {
  it('should show a DB snapshot with its recorded port, source database and tags', async () => {
    // Arrange
    const snapshot = createSnapshot('instance', 'lc-snap');
    mockApi({
      [API.snapshot('instance', 'lc-snap')]: { body: { snapshot } },
      [API.tags(snapshot.arn)]: { body: { tags: [{ key: 'team', value: 'backups' }] } },
      [API.instances]: { body: { instances: [createInstance('lc-pg')] } },
      [API.clusters]: { body: { clusters: [] } },
    });

    // Act
    renderApp('/rds/snapshots/instances/lc-snap');

    // Assert
    const details = within(
      (await screen.findByRole('heading', { level: 2, name: 'Details' })).closest('section') ??
        document.body,
    );
    expect(details.getByText(snapshot.arn)).toBeInTheDocument();
    expect(details.getByText('5433')).toBeInTheDocument();
    expect(details.getByText('125 MiBps')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'lc-pg' })).toHaveAttribute(
      'href',
      '/rds/databases/instances/lc-pg',
    );
    expect(await screen.findByText('backups')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage tags' })).toBeEnabled();
  });

  it('should show the cluster fields of a DB cluster snapshot', async () => {
    // Arrange
    const snapshot = createSnapshot('cluster', 'lc-clsnap');
    mockApi({
      [API.snapshot('cluster', 'lc-clsnap')]: { body: { snapshot } },
      [API.tags(snapshot.arn)]: { body: { tags: [] } },
      [API.instances]: { body: { instances: [] } },
      [API.clusters]: { body: { clusters: [] } },
    });

    // Act
    renderApp('/rds/snapshots/clusters/lc-clsnap');

    // Assert
    expect(await screen.findByText('DB cluster created time')).toBeInTheDocument();
    expect(screen.getByText('us-east-1a, us-east-1b')).toBeInTheDocument();
    expect(screen.getByText('provisioned')).toBeInTheDocument();
    expect(screen.queryByText('Storage throughput')).toBeNull();
  });

  it('should say so when the snapshot does not exist', async () => {
    // Arrange
    mockApi({
      [API.snapshot('instance', 'lc-nope')]: {
        status: 404,
        body: errorBody('DBSnapshotNotFoundFault', 'DBSnapshot not found: lc-nope'),
      },
    });

    // Act
    renderApp('/rds/snapshots/instances/lc-nope');

    // Assert
    expect(await screen.findByText('Snapshot not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View snapshots' })).toHaveAttribute(
      'href',
      '/rds/snapshots',
    );
  });
});
