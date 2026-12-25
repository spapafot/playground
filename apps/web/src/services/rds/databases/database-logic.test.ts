import { describe, expect, it } from 'vitest';

import { defaultStopSnapshotName, validateSnapshotName } from './actions/snapshot-name';
import { buildConnectInfo } from './connect-commands';
import { canModify, databaseActions } from './database-actions';
import { buildDatabaseRows, rowKey } from './database-rows';
import {
  formatBackupRetention,
  formatBytes,
  formatClusterMultiAz,
  formatInstanceSize,
  formatMaintenanceStatus,
  formatRecommendationSummary,
  formatWindow,
  logDownloadName,
} from './databases-format';
import {
  createAuroraCluster,
  createCluster,
  createInstance,
  createRecommendation,
} from './databases-test-data';

function enabledActions(actions: ReturnType<typeof databaseActions>): string[] {
  return actions.filter((action) => !action.disabled).map((action) => action.text);
}

describe('buildDatabaseRows', () => {
  it('should nest cluster members and read replicas when resources are grouped', () => {
    // Arrange
    const { cluster, writer, reader } = createAuroraCluster('lc-apg');
    const primary = createInstance('lc-pg', { readReplicaIds: ['lc-pg-replica'] });
    const replica = createInstance('lc-pg-replica', { readReplicaSourceId: 'lc-pg' });

    // Act
    const rows = buildDatabaseRows([writer, reader, primary, replica], [cluster], true, () => ({}));

    // Assert
    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(byId.get('lc-apg')).toMatchObject({
      parentKey: null,
      role: 'Regional cluster',
      size: '2 instances',
      zone: 'us-east-1',
      multiAZ: '2 Zones',
      engine: 'Aurora PostgreSQL',
    });
    expect(byId.get(writer.id)).toMatchObject({
      parentKey: rowKey('cluster', 'lc-apg'),
      role: 'Writer instance',
      size: 'Serverless v2 (0.5 - 2 ACUs)',
    });
    expect(byId.get(reader.id)?.role).toBe('Reader instance');
    expect(byId.get('lc-pg')?.role).toBe('Primary');
    expect(byId.get('lc-pg-replica')).toMatchObject({
      parentKey: rowKey('instance', 'lc-pg'),
      role: 'Replica',
    });
  });

  it('should list every database at the top level when resources are not grouped', () => {
    const { cluster, writer, reader } = createAuroraCluster('lc-apg');

    const rows = buildDatabaseRows([writer, reader], [cluster], false, () => ({}));

    expect(rows.every((row) => row.parentKey === null)).toBe(true);
  });

  it('should summarise the recommendations and maintenance of each row', () => {
    const instance = createInstance('lc-pg');

    const [row] = buildDatabaseRows([instance], [], true, () => ({
      recommendations: [
        createRecommendation('a', 'high'),
        createRecommendation('b', 'high'),
        createRecommendation('c', 'low'),
        createRecommendation('d', 'medium', { status: 'dismissed' }),
      ],
      maintenance: [],
    }));

    expect(row).toMatchObject({
      recommendations: '2 High, 1 Low',
      recommendationCount: 3,
      maintenance: 'none',
    });
  });
});

describe('databaseActions', () => {
  it('should offer Start instead of Stop temporarily for a stopped instance', () => {
    const instance = createInstance('lc-pg', { status: 'stopped' });

    const actions = databaseActions({ kind: 'instance', instance, cluster: null });

    expect(actions.map((action) => action.text)).toContain('Start');
    expect(enabledActions(actions)).toEqual(['Start', 'Delete', 'Restore to point in time']);
  });

  it('should not stop a read replica or an instance that has read replicas', () => {
    const primary = createInstance('lc-pg', { readReplicaIds: ['lc-pg-replica'] });
    const replica = createInstance('lc-pg-replica', { readReplicaSourceId: 'lc-pg' });

    const primaryActions = enabledActions(
      databaseActions({ kind: 'instance', instance: primary, cluster: null }),
    );
    const replicaActions = enabledActions(
      databaseActions({ kind: 'instance', instance: replica, cluster: null }),
    );

    expect(primaryActions).not.toContain('Stop temporarily');
    expect(primaryActions).not.toContain('Promote');
    expect(replicaActions).not.toContain('Stop temporarily');
    expect(replicaActions).toContain('Promote');
  });

  it('should offer only Reboot and Delete for a cluster member', () => {
    const { cluster, writer } = createAuroraCluster('lc-apg');

    const actions = databaseActions({ kind: 'instance', instance: writer, cluster });

    expect(actions.map((action) => action.text)).toEqual(['Reboot', 'Delete']);
  });

  it('should offer no cluster reboot and fail over only with a reader', () => {
    const { cluster } = createAuroraCluster('lc-apg');
    const single = createCluster('lc-one', { members: cluster.members.slice(0, 1) });

    const actions = databaseActions({ kind: 'cluster', cluster });
    const singleActions = databaseActions({ kind: 'cluster', cluster: single });

    expect(actions.map((action) => action.text)).not.toContain('Reboot');
    expect(enabledActions(actions)).toContain('Failover');
    expect(enabledActions(singleActions)).not.toContain('Failover');
    expect(actions.find((action) => action.id === 'add-reader')?.href).toBe(
      '/rds/databases/clusters/lc-apg/add-reader',
    );
  });

  it('should allow Modify only for an available database', () => {
    const stopped = createInstance('lc-pg', { status: 'stopped' });

    expect(canModify({ kind: 'instance', instance: stopped, cluster: null })).toBe(false);
    expect(canModify({ kind: 'cluster', cluster: createCluster('lc-apg') })).toBe(true);
  });
});

describe('buildConnectInfo', () => {
  it('should build a psql command that requires TLS', () => {
    const info = buildConnectInfo({
      engine: 'postgres',
      endpoint: { address: '127.0.0.1', port: 9300 },
      databaseName: null,
      masterUsername: 'postgres',
      caFile: "C:/Anna's Files/9297/ca.pem",
    });

    expect(info).toEqual({
      kind: 'postgres',
      command: 'psql "host=127.0.0.1 port=9300 dbname=postgres user=postgres sslmode=require"',
      verifyingCommand:
        'psql "host=127.0.0.1 port=9300 dbname=postgres user=postgres sslmode=verify-full ' +
        "sslrootcert='C:/Anna\\'s Files/9297/ca.pem'\"",
    });
  });

  it('should build a mysql command for MySQL, MariaDB and Aurora MySQL', () => {
    for (const engine of ['mysql', 'mariadb', 'aurora-mysql']) {
      const info = buildConnectInfo({
        engine,
        endpoint: { address: '127.0.0.1', port: 9301 },
        databaseName: 'app',
        masterUsername: 'admin',
        caFile: undefined,
      });

      expect(info).toEqual({ kind: 'mysql', command: 'mysql -h 127.0.0.1 -P 9301 -u admin -p' });
    }
  });

  it('should mark an engine the emulator does not serve and wait for an endpoint', () => {
    const base = { databaseName: null, masterUsername: 'admin', caFile: undefined };

    expect(buildConnectInfo({ ...base, engine: 'oracle-ee', endpoint: null })).toEqual({
      kind: 'unserved',
    });
    expect(buildConnectInfo({ ...base, engine: 'postgres', endpoint: null })).toBeNull();
  });

  it('should leave out the command with the certificate while its file is unknown', () => {
    const info = buildConnectInfo({
      engine: 'aurora-postgresql',
      endpoint: { address: '127.0.0.1', port: 9300 },
      databaseName: 'app',
      masterUsername: 'postgres',
      caFile: undefined,
    });

    expect(info).toMatchObject({ kind: 'postgres', verifyingCommand: null });
  });
});

describe('databases-format', () => {
  it('should format the console values', () => {
    expect(formatWindow('mon:08:00-mon:08:30')).toBe('mon:08:00-mon:08:30 UTC (GMT)');
    expect(formatBackupRetention(0)).toBe('Disabled');
    expect(formatBackupRetention(1)).toBe('Enabled (1 Day)');
    expect(formatBackupRetention(7)).toBe('Enabled (7 Days)');
    expect(formatBytes(175)).toBe('175 B');
    expect(formatBytes(1740)).toBe('1.7 kB');
    expect(logDownloadName('error/postgresql.log')).toBe('postgresql.log');
    expect(formatRecommendationSummary([])).toBe('-');
  });

  it('should read the maintenance status from the pending actions', () => {
    const action = {
      action: 'system-update',
      description: null,
      optInStatus: null,
      autoAppliedAfterDate: null,
      forcedApplyDate: null,
      currentApplyDate: null,
    };

    expect(formatMaintenanceStatus(undefined)).toBe('-');
    expect(formatMaintenanceStatus([action])).toBe('available');
    expect(formatMaintenanceStatus([{ ...action, optInStatus: 'next-maintenance' }])).toBe(
      'next window',
    );
    expect(formatMaintenanceStatus([{ ...action, forcedApplyDate: '2026-12-01T00:00:00Z' }])).toBe(
      'required',
    );
  });

  it('should size a provisioned instance by its class and count zones of a cluster', () => {
    const instance = createInstance('lc-pg');

    expect(formatInstanceSize(instance, null)).toBe('db.t3.micro');
    expect(formatClusterMultiAz([instance])).toBe('No');
  });
});

describe('snapshot names', () => {
  it('should accept the default names and refuse what RDS refuses', () => {
    const name = defaultStopSnapshotName('lc-pg', new Date(2026, 10, 21, 9, 5));

    expect(name).toBe('lc-pg-snapshot-20261121-0905');
    expect(validateSnapshotName(name)).toBeNull();
    expect(validateSnapshotName('')).toBe('Enter a snapshot name.');
    expect(validateSnapshotName('1-starts-with-a-digit')).not.toBeNull();
    expect(validateSnapshotName('two--hyphens')).not.toBeNull();
    expect(validateSnapshotName('ends-with-')).not.toBeNull();
  });
});
