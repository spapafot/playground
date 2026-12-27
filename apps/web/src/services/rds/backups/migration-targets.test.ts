import { describe, expect, it } from 'vitest';

import type { EngineVersion } from '../rds-types';
import { createSnapshot } from './backups-test-data';
import { auroraEngineOf, migrationTargets, preferredTarget } from './migration-targets';

function versions(...entries: [version: string, majorVersion: string][]): EngineVersion[] {
  return entries.map(([version, majorVersion]) => ({
    engine: 'aurora',
    version,
    majorVersion,
    description: null,
    parameterGroupFamily: null,
    isDefault: false,
    supportsReadReplica: false,
    exportableLogTypes: [],
    supportedCaCertificates: [],
    supportedEngineModes: [],
  }));
}

function snapshotOf(engine: string, engineVersion: string) {
  return createSnapshot('instance', 'lc-snap', { engine, engineVersion });
}

const AURORA_POSTGRESQL = versions(
  ['15.17', '15'],
  ['16.4', '16'],
  ['16.4-limitless', '16'],
  ['16.13', '16'],
  ['16.8', '16'],
  ['17.4', '17'],
);
const AURORA_MYSQL = versions(
  ['5.7.mysql_aurora.2.11.6', '5.7'],
  ['8.0.mysql_aurora.3.05.2', '8.0'],
  ['8.0.mysql_aurora.3.10.3', '8.0'],
);

describe('auroraEngineOf', () => {
  it.each([
    ['mysql', 'aurora-mysql'],
    ['postgres', 'aurora-postgresql'],
    ['mariadb', null],
  ])('should answer the Aurora engine for a snapshot of %s', (engine, expected) => {
    expect(auroraEngineOf(snapshotOf(engine, '1.0'))).toBe(expected);
  });

  it('should answer null for a DB cluster snapshot', () => {
    expect(auroraEngineOf(createSnapshot('cluster', 'lc-clsnap'))).toBeNull();
  });
});

describe('migrationTargets', () => {
  function targetVersions(engine: string, engineVersion: string) {
    const catalog = engine === 'mysql' ? AURORA_MYSQL : AURORA_POSTGRESQL;
    return migrationTargets(snapshotOf(engine, engineVersion), catalog).map(
      ({ version }) => version,
    );
  }

  it('should keep the major version of PostgreSQL and drop older minor versions', () => {
    expect(targetVersions('postgres', '16.8')).toEqual(['16.8', '16.13']);
  });

  it('should take an RDS release of a PostgreSQL version as that version', () => {
    expect(targetVersions('postgres', '15.17-rds.20260224')).toEqual(['15.17']);
  });

  it('should offer nothing for a PostgreSQL version that Aurora does not have', () => {
    expect(targetVersions('postgres', '18.3')).toEqual([]);
  });

  it('should offer the same and later major versions for MySQL', () => {
    expect(targetVersions('mysql', '5.7.44-rds.20250213')).toHaveLength(3);
    expect(targetVersions('mysql', '8.0.39')).toEqual([
      '8.0.mysql_aurora.3.05.2',
      '8.0.mysql_aurora.3.10.3',
    ]);
    expect(targetVersions('mysql', '8.4.4')).toEqual([]);
  });

  it('should prefer the newest version without a new major version', () => {
    const old = snapshotOf('mysql', '5.7.44');

    expect(preferredTarget(old, migrationTargets(old, AURORA_MYSQL))?.version).toBe(
      '5.7.mysql_aurora.2.11.6',
    );
    expect(preferredTarget(old, AURORA_MYSQL.slice(1))?.version).toBe('8.0.mysql_aurora.3.10.3');
  });
});
