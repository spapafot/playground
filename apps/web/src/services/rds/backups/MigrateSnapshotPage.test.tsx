import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { dbCluster, pickerRoutes } from '../create/create-test-data';
import { API, AWS_KEY_ARN, createSnapshot, KEY_ARN, KMS_KEYS } from './backups-test-data';
import type { Snapshot } from './backups-types';

const SNAPSHOT_API = API.snapshot('instance', 'lc-snap');
const MIGRATE_API = `${SNAPSHOT_API}/migrate`;
const PAGE = '/rds/snapshots/instances/lc-snap/migrate';
const CLUSTER = dbCluster({ id: 'lc-migrated' });

function mockMigration(
  snapshot: Partial<Snapshot> = {},
  overrides: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    ...pickerRoutes(),
    [SNAPSHOT_API]: {
      body: {
        snapshot: createSnapshot('instance', 'lc-snap', { engineVersion: '17.4', ...snapshot }),
      },
    },
    [API.kmsKeys]: { body: { keys: KMS_KEYS } },
    [`POST ${MIGRATE_API}`]: { status: 201, body: { cluster: CLUSTER, instances: [] } },
    [`${API.clusters}/lc-migrated`]: { body: { cluster: CLUSTER } },
    ...overrides,
  });
}

async function typeIdentifier(user: ReturnType<typeof userEvent.setup>) {
  await user.type(
    await screen.findByRole('textbox', { name: 'DB cluster identifier' }),
    'lc-migrated',
  );
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent(
      'db.r7g.large',
    ),
  );
}

describe('MigrateSnapshotPage', () => {
  it('should create an Aurora cluster with the version that takes the snapshot', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMigration();
    renderApp(PAGE);
    await typeIdentifier(user);
    expect(screen.getByRole('button', { name: /^DB engine version/ })).toHaveTextContent('17.9');
    expect(screen.getByRole('checkbox', { name: /^Enable encryption/ })).not.toBeChecked();

    // Act
    await user.click(screen.getByRole('button', { name: 'Migrate' }));

    // Assert
    expect(
      await screen.findByText('Successfully started migrating lc-snap to DB cluster lc-migrated.'),
    ).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', MIGRATE_API);
    expect(body).toMatchObject({
      id: 'lc-migrated',
      engineVersion: '17.9',
      port: 5432,
      storageType: 'aurora',
      writer: { instanceClass: 'db.r7g.large', autoMinorVersionUpgrade: true },
    });
    expect(body).not.toHaveProperty('kmsKeyId');
  });

  it('should encrypt the cluster of an unencrypted snapshot with the default key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMigration();
    renderApp(PAGE);
    await typeIdentifier(user);
    await user.click(screen.getByRole('checkbox', { name: /^Enable encryption/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Migrate' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', MIGRATE_API)[0]).toMatchObject({
        kmsKeyId: AWS_KEY_ARN,
      }),
    );
  });

  it('should offer the default key before anything has used it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMigration({}, { [API.kmsKeys]: { body: { keys: [] } } });
    renderApp(PAGE);
    await typeIdentifier(user);
    await user.click(screen.getByRole('checkbox', { name: /^Enable encryption/ }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^AWS KMS key/ })).toHaveTextContent(
        '(default) aws/rds',
      ),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Migrate' }));

    // Assert
    await screen.findByText('Successfully started migrating lc-snap to DB cluster lc-migrated.');
    expect(getRequestBodies(fetchMock, 'POST', MIGRATE_API)).toEqual([
      expect.objectContaining({ kmsKeyId: 'alias/aws/rds' }),
    ]);
  });

  it('should keep the key of an encrypted snapshot', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMigration({ encrypted: true, kmsKeyId: KEY_ARN });
    renderApp(PAGE);
    await typeIdentifier(user);
    const checkbox = screen.getByRole('checkbox', { name: /^Enable encryption/ });
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();

    // Act
    await user.click(screen.getByRole('button', { name: 'Migrate' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', MIGRATE_API)[0]).toMatchObject({
        kmsKeyId: KEY_ARN,
      }),
    );
  });

  it('should ask for a key when the keys could not be loaded', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMigration(
      {},
      { [API.kmsKeys]: { status: 500, body: errorBody('KMSInternalException', 'No answer') } },
    );
    renderApp(PAGE);
    await typeIdentifier(user);
    await user.click(screen.getByRole('checkbox', { name: /^Enable encryption/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Migrate' }));

    // Assert
    expect(await screen.findByText('Choose an AWS KMS key.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', MIGRATE_API)).toEqual([]);
  });

  it('should say when Aurora has no version for the snapshot', async () => {
    mockMigration({ engineVersion: '18.3' });

    renderApp(PAGE);

    expect(
      await screen.findByText(/There is no version of .* for a snapshot of PostgreSQL 18\.3\./),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Migrate' })).not.toBeInTheDocument();
  });

  it('should offer no form for an engine without an Aurora edition', async () => {
    mockMigration({ engine: 'mariadb', engineVersion: '11.4.4' });

    renderApp(PAGE);

    expect(
      await screen.findByText(/Only snapshots of MySQL and PostgreSQL can be migrated to Aurora/),
    ).toBeInTheDocument();
  });

  it('should keep the form with the reason when RDS refuses the migration', async () => {
    // Arrange
    const user = userEvent.setup();
    mockMigration(
      {},
      {
        [`POST ${MIGRATE_API}`]: {
          status: 409,
          body: errorBody('DBClusterAlreadyExistsFault', 'DB Cluster already exists'),
        },
      },
    );
    renderApp(PAGE);
    await typeIdentifier(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Migrate' }));

    // Assert
    expect(await screen.findByText('DB Cluster already exists')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'DB cluster identifier' })).toHaveValue(
      'lc-migrated',
    );
  });
});
