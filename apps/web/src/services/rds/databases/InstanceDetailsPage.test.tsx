import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createIntegration } from '../connections/connections-test-data';
import { createAccountRecommendation } from '../operations/operations-test-data';
import { createAuroraCluster, createInstance } from './databases-test-data';

const INSTANCE_ID = 'lc-pg';
const DETAILS_PATH = `/rds/databases/instances/${INSTANCE_ID}`;
const INSTANCE_API = `/api/rds/db-instances/${INSTANCE_ID}`;

function mockInstance(
  instance = createInstance(INSTANCE_ID),
  routes: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [`GET ${INSTANCE_API}`]: { body: { instance } },
    '/api/rds/db-instances': { body: { instances: [instance] } },
    '/api/rds/db-clusters': { body: { clusters: [] } },
    ...routes,
  });
}

describe('InstanceDetailsPage', () => {
  it('should show the summary and the endpoint with a ready psql command', async () => {
    // Arrange
    mockInstance();

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: INSTANCE_ID })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Connectivity & security' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('9300')).toBeInTheDocument();
    expect(screen.getByText('Connect from this machine')).toBeInTheDocument();
    expect(
      screen.getByText(
        'psql "host=127.0.0.1 port=9300 dbname=postgres user=postgres sslmode=require"',
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        'psql "host=127.0.0.1 port=9300 dbname=postgres user=postgres sslmode=verify-full ' +
          "sslrootcert='C:/My Files/emulator/9297/ca.pem'\"",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Monitoring' })).not.toBeInTheDocument();
  });

  it('should say the endpoint is not served for an engine the emulator only records', async () => {
    mockInstance(createInstance(INSTANCE_ID, { engine: 'oracle-ee' }));

    renderApp(DETAILS_PATH);

    expect(
      await screen.findByText(/The emulator does not serve Oracle Enterprise Edition/),
    ).toBeInTheDocument();
  });

  it("should show an Aurora member's master user, encryption and security groups from its cluster", async () => {
    // Arrange: the emulator reports placeholders on a member; the cluster has the real values
    const { cluster: baseCluster, writer: baseWriter } = createAuroraCluster('lc-apg');
    const cluster = {
      ...baseCluster,
      masterUsername: 'postgres',
      storageEncrypted: true,
      securityGroups: [{ id: 'sg-cluster', status: 'active' }],
    };
    const writer = {
      ...baseWriter,
      masterUsername: null,
      storageEncrypted: false,
      storageType: 'gp3',
      securityGroups: [{ id: 'sg-placeholder', status: 'active' }],
    };
    mockApi({
      [`GET /api/rds/db-instances/${writer.id}`]: { body: { instance: writer } },
      '/api/rds/db-instances': { body: { instances: [writer] } },
      '/api/rds/db-clusters': { body: { clusters: [cluster] } },
    });

    // Act
    renderApp(`/rds/databases/instances/${writer.id}?tab=configuration`);

    // Assert
    expect(await screen.findByText('postgres')).toBeInTheDocument();
    expect(screen.getByText('Enabled')).toBeInTheDocument();
    expect(screen.getByText('Aurora Standard')).toBeInTheDocument();
    expect(screen.queryByText('gp3')).toBeNull();
  });

  it('should show the not found state for a missing instance', async () => {
    mockApi({
      [`GET ${INSTANCE_API}`]: {
        status: 404,
        body: errorBody('DBInstanceNotFoundFault', 'DBInstance lc-pg not found.'),
      },
    });

    renderApp(DETAILS_PATH);

    expect(await screen.findByText('DB instance not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View databases' })).toBeInTheDocument();
  });

  it('should list the events and show a log file in the viewer', async () => {
    // Arrange
    const user = userEvent.setup();
    mockInstance(undefined, {
      [`${INSTANCE_API}/events`]: {
        body: {
          events: [
            {
              date: '2026-11-21T07:56:44.000Z',
              message: 'DB instance created',
              categories: ['creation'],
              sourceId: INSTANCE_ID,
              sourceType: 'db-instance',
            },
          ],
        },
      },
      [`${INSTANCE_API}/logs`]: {
        body: {
          logFiles: [
            { name: 'error/postgresql.log', lastWritten: '2026-11-21T07:56:44.000Z', size: 175 },
          ],
        },
      },
      [`${INSTANCE_API}/logs/content?fileName=error%2Fpostgresql.log`]: {
        body: { content: 'DB instance status is now available\n' },
      },
    });
    renderApp(`${DETAILS_PATH}?tab=logs`);

    // Act
    expect(await screen.findByText('DB instance created')).toBeInTheDocument();
    await user.click(await screen.findByRole('radio', { name: 'Select error/postgresql.log' }));
    await user.click(screen.getByRole('button', { name: 'View' }));

    // Assert
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText(/DB instance status is now available/)).toBeInTheDocument();
    expect(screen.getByText('175 B')).toBeInTheDocument();
  });

  it('should list the pending modifications and the snapshots', async () => {
    mockInstance(
      createInstance(INSTANCE_ID, { pendingModifiedValues: { DBInstanceClass: 'db.t3.small' } }),
      {
        [`${INSTANCE_API}/pending-maintenance-actions`]: { body: { actions: [] } },
        [`${INSTANCE_API}/snapshots`]: {
          body: {
            snapshots: [
              {
                id: 'lc-pg-final',
                arn: 'arn:aws:rds:us-east-1:000000000000:snapshot:lc-pg-final',
                status: 'available',
                type: 'manual',
                createTime: '2026-11-21T08:00:00.000Z',
                engine: 'postgres',
              },
            ],
          },
        },
      },
    );

    renderApp(`${DETAILS_PATH}?tab=maintenance`);

    expect(await screen.findByText('Instance class: db.t3.small')).toBeInTheDocument();
    expect(screen.getByText('mon:08:00-mon:08:30 UTC (GMT)')).toBeInTheDocument();
    expect(screen.getByText('Enabled (1 Day)')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'lc-pg-final' })).toHaveAttribute(
      'href',
      '/rds/snapshots/instances/lc-pg-final',
    );
    expect(await screen.findByText('No pending maintenance')).toBeInTheDocument();
  });

  it('should save the tags from the Manage tags dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const instance = createInstance(INSTANCE_ID);
    const fetchMock = mockInstance(instance, {
      [`/api/rds/tags?resourceArn=${encodeURIComponent(instance.arn)}`]: {
        body: { tags: [{ key: 'team', value: 'data' }] },
      },
      'PUT /api/rds/tags': { status: 204 },
    });
    renderApp(`${DETAILS_PATH}?tab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    fireEvent.change(dialog.getByDisplayValue('data'), { target: { value: 'platform' } });
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated the tags of lc-pg.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', '/api/rds/tags')).toEqual([
      {
        resourceArn: instance.arn,
        tags: [{ key: 'team', value: 'platform' }],
        loaded: [{ key: 'team', value: 'data' }],
      },
    ]);
  });

  it('should keep the Manage tags dialog open with the reason when the save fails', async () => {
    // Arrange
    const user = userEvent.setup();
    const instance = createInstance(INSTANCE_ID);
    mockInstance(instance, {
      [`/api/rds/tags?resourceArn=${encodeURIComponent(instance.arn)}`]: {
        body: { tags: [{ key: 'team', value: 'data' }] },
      },
      'PUT /api/rds/tags': {
        status: 400,
        body: { error: { code: 'InvalidParameterValue', message: 'Too many tags.' } },
      },
    });
    renderApp(`${DETAILS_PATH}?tab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    fireEvent.change(dialog.getByDisplayValue('data'), { target: { value: 'platform' } });
    await user.click(dialog.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await dialog.findByText('Too many tags.')).toBeInTheDocument();
    expect(dialog.getByDisplayValue('platform')).toBeInTheDocument();
  });

  it('should list only its own recommendations on the Recommendations tab', async () => {
    // Arrange
    mockInstance(createInstance(INSTANCE_ID), {
      '/api/rds/recommendations': {
        body: {
          recommendations: [
            createAccountRecommendation('own', {
              typeDetection: 'Automated backups are turned off.',
              resource: { kind: 'instance', id: INSTANCE_ID },
            }),
            createAccountRecommendation('of-a-cluster', {
              typeDetection: 'Enhanced Monitoring is turned off.',
              resource: { kind: 'cluster', id: INSTANCE_ID },
            }),
          ],
        },
      },
    });

    // Act
    renderApp(`${DETAILS_PATH}?tab=recommendations`);

    // Assert
    const table = await screen.findByRole('table', { name: 'Recommendations' });
    expect(await within(table).findByText('Automated backups are turned off.')).toBeInTheDocument();
    expect(within(table).queryByText('Enhanced Monitoring is turned off.')).not.toBeInTheDocument();
    expect(
      within(table).queryByRole('columnheader', { name: /Resource identifier/ }),
    ).not.toBeInTheDocument();
  });

  it('should list the integrations that it is the source of, and start a new one', async () => {
    // Arrange
    const user = userEvent.setup();
    const instance = createInstance(INSTANCE_ID, { engine: 'postgres' });
    mockInstance(instance, {
      '/api/rds/integrations': {
        body: {
          integrations: [
            createIntegration('lc-own', { sourceArn: instance.arn }),
            createIntegration('lc-other'),
          ],
        },
      },
    });
    renderApp(DETAILS_PATH);

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Zero-ETL integrations' }));

    // Assert
    expect(await screen.findByRole('link', { name: 'lc-own' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'lc-other' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create zero-ETL integration' }));
    expect(
      await screen.findByRole('button', { name: new RegExp(`Source database.*${INSTANCE_ID}`) }),
    ).toBeInTheDocument();
  });

  it('should have no Zero-ETL tab for a database that cannot be a source', async () => {
    mockInstance(createInstance(INSTANCE_ID, { engine: 'mariadb' }));

    renderApp(`${DETAILS_PATH}?tab=zero-etl`);

    expect(await screen.findByRole('tab', { name: 'Connectivity & security' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByRole('tab', { name: 'Zero-ETL integrations' })).not.toBeInTheDocument();
  });

  it('should delete with a final snapshot and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockInstance(undefined, {
      [`DELETE ${INSTANCE_API}`]: { status: 204 },
    });
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('heading', { name: 'Delete lc-pg instance?' })).toBeInTheDocument();

    // Act
    await user.click(
      dialog.getByRole('checkbox', { name: /I acknowledge that upon instance deletion/ }),
    );
    await user.type(dialog.getByPlaceholderText('delete me'), 'delete me');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Deleting lc-pg.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: /Databases/ })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', INSTANCE_API)).toEqual([
      { finalSnapshotId: 'lc-pg-final-snapshot', deleteAutomatedBackups: true },
    ]);
  });

  it('should keep Delete disabled while deletion protection is on', async () => {
    const user = userEvent.setup();
    mockInstance(createInstance(INSTANCE_ID, { deletionProtection: true }));
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));

    await user.type(dialog.getByPlaceholderText('delete me'), 'delete me');

    expect(dialog.getByText(/Deletion protection is turned on for lc-pg/)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('should reboot a Multi-AZ instance with failover', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockInstance(
      createInstance(INSTANCE_ID, { multiAZ: true, secondaryAvailabilityZone: 'us-east-1b' }),
      { [`POST ${INSTANCE_API}/reboot`]: { status: 204 } },
    );
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Reboot' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Reboot with failover/ }));
    await user.click(dialog.getByRole('button', { name: 'Confirm' }));

    // Assert
    expect(await screen.findByText('Rebooting lc-pg.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${INSTANCE_API}/reboot`)).toEqual([
      { forceFailover: true },
    ]);
  });

  it('should promote a read replica', async () => {
    const user = userEvent.setup();
    const fetchMock = mockInstance(createInstance(INSTANCE_ID, { readReplicaSourceId: 'lc-src' }), {
      [`POST ${INSTANCE_API}/promote`]: { status: 204 },
    });
    renderApp(DETAILS_PATH);
    await user.click(await screen.findByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Promote' }));
    const dialog = within(await screen.findByRole('dialog'));

    await user.click(dialog.getByRole('button', { name: 'Promote read replica' }));

    expect(await screen.findByText('Promoting lc-pg.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${INSTANCE_API}/promote`)).toEqual([{}]);
  });
});
