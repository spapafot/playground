import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { dbCluster, dbInstance, pickerRoutes, RDS, writerInstance } from './create-test-data';
import type { ClusterSnapshotSource } from './create-types';

const INSTANCE_ID = 'lc-rds-create-pg';
const CLUSTER_ID = 'lc-rds-create-apg';

type User = ReturnType<typeof userEvent.setup>;

async function typeIdentifier(user: User, name: string, value: string) {
  const input = await screen.findByRole('textbox', { name });
  await user.clear(input);
  await user.type(input, value);
}

function instanceRoutes() {
  return {
    ...pickerRoutes(),
    [`GET ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance: dbInstance() } },
  };
}

describe('RestoreInstancePointInTimePage', () => {
  it('should refuse a custom time outside the restorable window', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(instanceRoutes());
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/restore-point-in-time`);
    await typeIdentifier(user, 'DB instance identifier', 'lc-rds-create-pitr');
    await user.click(screen.getByRole('radio', { name: /^Custom date and time/ }));
    const date = screen.getByPlaceholderText('YYYY/MM/DD');
    await user.clear(date);
    await user.type(date, '2026/11/20');

    // Act
    await user.click(screen.getByRole('button', { name: 'Restore to point in time' }));

    // Assert
    expect(await screen.findByText(/^Choose a time from/)).toBeInTheDocument();
    expect(
      getRequestBodies(
        fetchMock,
        'POST',
        `${RDS}/db-instances/${INSTANCE_ID}/restore-point-in-time`,
      ),
    ).toHaveLength(0);
  });

  it('should restore to the latest restorable time', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...instanceRoutes(),
      [`POST ${RDS}/db-instances/${INSTANCE_ID}/restore-point-in-time`]: {
        status: 201,
        body: { instance: dbInstance({ id: 'lc-rds-create-pitr', status: 'creating' }) },
      },
    });
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/restore-point-in-time`);
    await typeIdentifier(user, 'DB instance identifier', 'lc-rds-create-pitr');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent(
        'db.t4g.micro',
      ),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Restore to point in time' }));

    // Assert
    await waitFor(() =>
      expect(
        getRequestBodies(
          fetchMock,
          'POST',
          `${RDS}/db-instances/${INSTANCE_ID}/restore-point-in-time`,
        ),
      ).toHaveLength(1),
    );
    const [body] = getRequestBodies(
      fetchMock,
      'POST',
      `${RDS}/db-instances/${INSTANCE_ID}/restore-point-in-time`,
    );
    expect(body).toMatchObject({
      id: 'lc-rds-create-pitr',
      instanceClass: 'db.t4g.micro',
      subnetGroupName: 'default',
    });
    expect((body as { restoreTime?: string }).restoreTime).toBeUndefined();
  });
});

describe('CreateReadReplicaPage', () => {
  it('should create the replica without a subnet group', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...instanceRoutes(),
      [`POST ${RDS}/db-instances/${INSTANCE_ID}/read-replicas`]: {
        status: 201,
        body: { instance: dbInstance({ id: 'lc-rds-create-replica', status: 'creating' }) },
      },
    });
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/read-replica`);
    await typeIdentifier(user, 'DB instance identifier', 'lc-rds-create-replica');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent(
        'db.t4g.micro',
      ),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create read replica' }));

    // Assert
    await waitFor(() =>
      expect(
        getRequestBodies(fetchMock, 'POST', `${RDS}/db-instances/${INSTANCE_ID}/read-replicas`),
      ).toHaveLength(1),
    );
    const [body] = getRequestBodies(
      fetchMock,
      'POST',
      `${RDS}/db-instances/${INSTANCE_ID}/read-replicas`,
    );
    expect(body).toMatchObject({ id: 'lc-rds-create-replica', instanceClass: 'db.t4g.micro' });
    expect(body).not.toHaveProperty('subnetGroupName');
  });
});

const CLUSTER_SNAPSHOT: ClusterSnapshotSource = {
  id: 'lc-rds-create-snap',
  arn: 'arn:aws:rds:us-east-1:000000000000:cluster-snapshot:lc-rds-create-snap',
  clusterId: CLUSTER_ID,
  status: 'available',
  engine: 'aurora-postgresql',
  engineVersion: '17.9',
  storageType: 'aurora',
  encrypted: true,
  masterUsername: 'postgres',
  vpcId: null,
  createTime: '2026-11-21T08:05:00.000Z',
};

describe('RestoreClusterSnapshotPage', () => {
  it('should restore a Serverless v2 cluster with its writer', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...pickerRoutes(),
      [`${RDS}/create-options/db-cluster-snapshots/${CLUSTER_SNAPSHOT.id}`]: {
        body: { snapshot: CLUSTER_SNAPSHOT },
      },
      [`POST ${RDS}/db-cluster-snapshots/${CLUSTER_SNAPSHOT.id}/restore`]: {
        status: 201,
        body: { cluster: dbCluster({ id: 'lc-rds-create-restored' }), instances: [] },
      },
    });
    renderApp(`/rds/snapshots/clusters/${CLUSTER_SNAPSHOT.id}/restore`);
    await typeIdentifier(user, 'DB cluster identifier', 'lc-rds-create-restored');

    // Act
    await user.click(screen.getByRole('button', { name: 'Restore DB cluster' }));

    // Assert
    await waitFor(() =>
      expect(
        getRequestBodies(
          fetchMock,
          'POST',
          `${RDS}/db-cluster-snapshots/${CLUSTER_SNAPSHOT.id}/restore`,
        ),
      ).toHaveLength(1),
    );
    expect(
      getRequestBodies(
        fetchMock,
        'POST',
        `${RDS}/db-cluster-snapshots/${CLUSTER_SNAPSHOT.id}/restore`,
      )[0],
    ).toMatchObject({
      id: 'lc-rds-create-restored',
      writer: { instanceClass: 'db.serverless' },
      serverlessV2Scaling: { minCapacity: 0.5, maxCapacity: 16 },
      storageType: 'aurora',
    });
  });
});

describe('AddReaderPage', () => {
  it('should add a serverless reader to the cluster', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...pickerRoutes(),
      [`GET ${RDS}/db-clusters/${CLUSTER_ID}`]: { body: { cluster: dbCluster() } },
      [`GET ${RDS}/db-instances`]: { body: { instances: [writerInstance()] } },
      [`POST ${RDS}/db-instances`]: {
        status: 201,
        body: { instance: dbInstance({ id: `${CLUSTER_ID}-instance-2` }) },
      },
    });
    renderApp(`/rds/databases/clusters/${CLUSTER_ID}/add-reader`);
    expect(await screen.findByRole('textbox', { name: 'DB instance identifier' })).toHaveValue(
      `${CLUSTER_ID}-instance-2`,
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Add reader' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', `${RDS}/db-instances`)).toHaveLength(1),
    );
    expect(getRequestBodies(fetchMock, 'POST', `${RDS}/db-instances`)[0]).toMatchObject({
      id: `${CLUSTER_ID}-instance-2`,
      engine: 'aurora-postgresql',
      clusterId: CLUSTER_ID,
      instanceClass: 'db.serverless',
    });
  });
});
