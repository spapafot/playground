// Fixtures for the database page tests, shaped like the emulator's answers (probe of 2026-11-21).
import { testRegion } from '../lightsail-test-data';
import type { DatabaseBlueprint, DatabaseBundle } from '../lightsail-types';
import type { DatabaseSnapshotSummary, DatabaseSummary } from './databases-types';

export const DATABASES_API = '/api/lightsail/databases';
export const DATABASE_SNAPSHOTS_API = '/api/lightsail/database-snapshots';

export function databaseApi(name: string, suffix = ''): string {
  return `${DATABASES_API}/${encodeURIComponent(name)}${suffix}`;
}

export function databaseSnapshotApi(name: string): string {
  return `${DATABASE_SNAPSHOTS_API}/${encodeURIComponent(name)}`;
}

export const testDatabaseBlueprints: DatabaseBlueprint[] = [
  {
    blueprintId: 'mysql_8_4',
    engine: 'mysql',
    engineVersion: '8.4.11',
    engineDescription: 'MySQL Community Edition',
    engineVersionDescription: 'MySQL 8.4.11',
    isEngineDefault: true,
  },
  {
    blueprintId: 'postgres_17',
    engine: 'postgres',
    engineVersion: '17.11',
    engineDescription: 'PostgreSQL',
    engineVersionDescription: 'PostgreSQL 17.11-R1',
    isEngineDefault: false,
  },
  {
    blueprintId: 'postgres_18',
    engine: 'postgres',
    engineVersion: '18.6',
    engineDescription: 'PostgreSQL',
    engineVersionDescription: 'PostgreSQL 18.6-R1',
    isEngineDefault: true,
  },
];

function bundle(overrides: Partial<DatabaseBundle> & { bundleId: string }): DatabaseBundle {
  return {
    name: overrides.bundleId,
    price: 15,
    cpuCount: 2,
    ramSizeInGb: 1,
    diskSizeInGb: 40,
    transferPerMonthInGb: 100,
    isEncrypted: true,
    isActive: true,
    isHighAvailability: overrides.bundleId.includes('_ha_'),
    ...overrides,
  };
}

export const testDatabaseBundles: DatabaseBundle[] = [
  bundle({ bundleId: 'small_2_0', name: 'Small', price: 30, ramSizeInGb: 2, diskSizeInGb: 80 }),
  bundle({ bundleId: 'micro_2_0', name: 'Micro' }),
  bundle({ bundleId: 'micro_ha_2_0', name: 'Micro with High Availability', price: 30 }),
  bundle({
    bundleId: 'small_ha_2_0',
    name: 'Small with High Availability',
    price: 60,
    ramSizeInGb: 2,
    diskSizeInGb: 80,
  }),
];

export function testDatabase(overrides: Partial<DatabaseSummary> = {}): DatabaseSummary {
  return {
    name: 'lc-ls-db-1',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:RelationalDatabase/f5d68375-313e-f199-84c9-8ad30dacb834',
    createdAt: '2026-11-21T13:12:31.244Z',
    location: { regionName: 'us-east-1', availabilityZone: 'us-east-1a' },
    engine: 'mysql',
    engineVersion: '8.4.11',
    blueprintId: 'mysql_8_4',
    bundleId: 'micro_2_0',
    cpuCount: 2,
    ramSizeInGb: 1,
    diskSizeInGb: 40,
    state: 'available',
    secondaryAvailabilityZone: null,
    masterUsername: 'dbmasteruser',
    masterDatabaseName: 'dbmaster',
    endpoint: {
      address: '127.0.0.1',
      port: 9300,
      emulatorAddress: '0.0.0.0',
      hasUnknownPort: false,
    },
    publiclyAccessible: false,
    backupRetentionEnabled: true,
    preferredBackupWindow: '01:00-01:30',
    preferredMaintenanceWindow: 'Tue:11:30-Tue:12:00',
    latestRestorableTime: null,
    caCertificateIdentifier: 'rds-ca-rsa2048-g1',
    tags: [],
    ...overrides,
  };
}

export function testDatabaseSnapshot(
  overrides: Partial<DatabaseSnapshotSummary> = {},
): DatabaseSnapshotSummary {
  return {
    name: 'lc-ls-db-1-snap',
    arn: 'arn:aws:lightsail:us-east-1:000000000000:RelationalDatabaseSnapshot/713746b7-31da-edf9-c53d-bdddc3c9526c',
    createdAt: '2026-11-21T13:13:11.871Z',
    location: { regionName: 'us-east-1', availabilityZone: 'us-east-1a' },
    engine: 'mysql',
    engineVersion: '8.4.11',
    sizeInGb: 40,
    state: 'available',
    fromDatabaseName: 'lc-ls-db-1',
    fromDatabaseArn:
      'arn:aws:lightsail:us-east-1:000000000000:RelationalDatabase/f5d68375-313e-f199-84c9-8ad30dacb834',
    fromBundleId: 'micro_2_0',
    fromBlueprintId: 'mysql_8_4',
    tags: [],
    ...overrides,
  };
}

/** The mockApi routes the create form needs for its location, engines and plans. */
export const databaseCatalogRoutes = {
  '/api/lightsail/catalog/region': { body: { region: testRegion } },
  '/api/lightsail/catalog/database-blueprints': { body: { blueprints: testDatabaseBlueprints } },
  '/api/lightsail/catalog/database-bundles': { body: { bundles: testDatabaseBundles } },
};
