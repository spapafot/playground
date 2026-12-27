import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  type MockApiResponse,
  renderApp,
} from '../../../test/test-utils';
import { dbCluster, dbInstance, pickerRoutes, RDS, writerInstance } from './create-test-data';
import type { ClusterSnapshotSource, InstanceSnapshotSource } from './create-types';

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

/** What an upgrade from PostgreSQL 17 to 18 leaves: the version is new, the groups are not. */
const UPGRADED = dbInstance({
  parameterGroups: [{ name: 'default.postgres17', applyStatus: 'in-sync' }],
  optionGroups: [{ name: 'default:postgres-17', status: 'in-sync' }],
});

const INSTANCE_SNAPSHOT: InstanceSnapshotSource = {
  id: 'lc-rds-create-pg-snap',
  arn: 'arn:aws:rds:us-east-1:000000000000:snapshot:lc-rds-create-pg-snap',
  instanceId: INSTANCE_ID,
  status: 'available',
  engine: 'postgres',
  engineVersion: '18.3',
  storageType: 'gp3',
  allocatedStorage: 20,
  iops: null,
  encrypted: false,
  masterUsername: 'postgres',
  port: 5432,
  vpcId: null,
  availabilityZone: 'us-east-1a',
  optionGroupName: 'default:postgres-17',
  createTime: '2026-11-21T08:05:00.000Z',
};

describe('groups of a source that was upgraded to a new major version', () => {
  const NEW_GROUPS = {
    parameterGroupName: 'default.postgres18',
    optionGroupName: 'default:postgres-18',
  };

  it.each([
    ['Restore to point in time', 'restore-point-in-time', 'restore-point-in-time'],
    ['Create read replica', 'read-replica', 'read-replicas'],
  ])('should send the default groups of the version with "%s"', async (submit, page, action) => {
    // Arrange
    const user = userEvent.setup();
    const path = `${RDS}/db-instances/${INSTANCE_ID}/${action}`;
    const fetchMock = mockApi({
      ...instanceRoutes(),
      [`GET ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance: UPGRADED } },
      [`POST ${path}`]: { status: 201, body: { instance: dbInstance({ id: 'lc-new' }) } },
    });
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/${page}`);
    await typeIdentifier(user, 'DB instance identifier', 'lc-new');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent(
        'db.t4g.micro',
      ),
    );
    expect(screen.getByRole('button', { name: /^DB parameter group/ })).toHaveTextContent(
      'default.postgres18',
    );

    // Act
    await user.click(screen.getByRole('button', { name: submit }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', path)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'POST', path)[0]).toMatchObject(NEW_GROUPS);
  });

  async function restoreSnapshot(
    optionGroupName: string,
    groups: Record<string, MockApiResponse> = {},
  ) {
    const user = userEvent.setup();
    const path = `${RDS}/db-snapshots/${INSTANCE_SNAPSHOT.id}/restore`;
    const fetchMock = mockApi({
      ...pickerRoutes(),
      ...groups,
      [`${RDS}/create-options/db-snapshots/${INSTANCE_SNAPSHOT.id}`]: {
        body: { snapshot: { ...INSTANCE_SNAPSHOT, optionGroupName } },
      },
      [`POST ${path}`]: { status: 201, body: { instance: dbInstance({ id: 'lc-new' }) } },
    });
    renderApp(`/rds/snapshots/instances/${INSTANCE_SNAPSHOT.id}/restore`);
    await typeIdentifier(user, 'DB instance identifier', 'lc-new');
    await user.click(screen.getByRole('button', { name: /^Instance type/ }));
    await user.click(await screen.findByRole('option', { name: /db\.t4g\.micro/ }));
    const shown = screen.getByRole('button', { name: /^Option group/ }).textContent;
    await user.click(screen.getByRole('button', { name: 'Restore DB instance' }));
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', path)).toHaveLength(1));
    const sent = getRequestBodies(fetchMock, 'POST', path)[0] as { optionGroupName?: string };
    return { shown, sent: sent.optionGroupName };
  }

  it('should restore a snapshot with the option group that the form shows', async () => {
    // Act
    const { shown, sent } = await restoreSnapshot('default:postgres-17');

    // Assert
    expect(shown).toContain('default:postgres-18');
    expect(sent).toBe('default:postgres-18');
  });

  it('should keep an own option group of the snapshot that fits its version', async () => {
    // Act
    const { shown, sent } = await restoreSnapshot('lc-options-18', {
      [`${RDS}/create-options/option-groups?engine=postgres&majorVersion=18`]: {
        body: {
          optionGroups: [
            { name: 'default:postgres-18', description: null, isDefault: true },
            { name: 'lc-options-18', description: null, isDefault: false },
          ],
        },
      },
    });

    // Assert
    expect(shown).toContain('lc-options-18');
    expect(sent).toBe('lc-options-18');
  });

  it('should restore a cluster with the default groups of its version', async () => {
    // Arrange
    const user = userEvent.setup();
    const path = `${RDS}/db-clusters/${CLUSTER_ID}/restore-point-in-time`;
    const fetchMock = mockApi({
      ...pickerRoutes(),
      [`GET ${RDS}/db-clusters/${CLUSTER_ID}`]: {
        body: { cluster: dbCluster({ parameterGroupName: 'default.aurora-postgresql16' }) },
      },
      [`GET ${RDS}/db-instances`]: {
        body: {
          instances: [
            {
              ...writerInstance(),
              parameterGroups: [{ name: 'lc-params-16', applyStatus: 'in-sync' }],
            },
          ],
        },
      },
      [`POST ${path}`]: {
        status: 201,
        body: { cluster: dbCluster({ id: 'lc-new' }), instances: [] },
      },
    });
    renderApp(`/rds/databases/clusters/${CLUSTER_ID}/restore-point-in-time`);
    await typeIdentifier(user, 'DB cluster identifier', 'lc-new');

    // Act
    await user.click(screen.getByRole('button', { name: 'Restore to point in time' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', path)).toHaveLength(1));
    expect(getRequestBodies(fetchMock, 'POST', path)[0]).toMatchObject({
      clusterParameterGroupName: 'default.aurora-postgresql17',
      writer: { parameterGroupName: 'default.aurora-postgresql17' },
    });
  });

  it('should not open the form while the groups could not be read', async () => {
    // Arrange
    mockApi({
      ...instanceRoutes(),
      [`GET ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance: UPGRADED } },
      [`${RDS}/create-options/option-groups?engine=postgres&majorVersion=18`]: {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'The emulator did not answer.'),
      },
    });

    // Act
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/restore-point-in-time`);

    // Assert
    expect(await screen.findByText('Failed to load parameter and option groups')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Restore to point in time' })).toBeNull();
  });
});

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
