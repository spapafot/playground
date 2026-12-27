import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  dbCluster,
  dbInstance,
  pickerRoutes,
  RDS,
  VALID_STORAGE,
  writerInstance,
  engineVersion,
  ENGINES,
} from './create-test-data';

const INSTANCE_ID = 'lc-rds-create-pg';
const CLUSTER_ID = 'lc-rds-create-apg';

function instanceRoutes() {
  return {
    ...pickerRoutes(),
    [`GET ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance: dbInstance() } },
    [`${RDS}/db-instances/${INSTANCE_ID}/valid-modifications`]: {
      body: { storage: VALID_STORAGE },
    },
  };
}

describe('ModifyInstancePage', () => {
  it('should list the changed class and apply it immediately', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...instanceRoutes(),
      [`PATCH ${RDS}/db-instances/${INSTANCE_ID}`]: {
        body: { instance: dbInstance({ status: 'modifying' }) },
      },
    });
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/modify`);
    await screen.findByRole('heading', { level: 1, name: `Modify DB instance: ${INSTANCE_ID}` });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Instance type/ })).toHaveTextContent(
        'db.t4g.micro',
      ),
    );
    await user.click(screen.getByRole('button', { name: /^Instance type/ }));
    await user.click(await screen.findByRole('option', { name: /db\.t4g\.small/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByText('Summary of modifications');
    await user.click(screen.getByRole('radio', { name: /^Apply immediately/ }));
    await user.click(screen.getByRole('button', { name: 'Modify DB instance' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${RDS}/db-instances/${INSTANCE_ID}`)).toEqual([
        { applyImmediately: true, instanceClass: 'db.t4g.small', loaded: expect.anything() },
      ]),
    );
  });

  it('should show no modifications and keep the submit button off when nothing changed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(instanceRoutes());
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/modify`);
    await screen.findByRole('heading', { level: 1, name: `Modify DB instance: ${INSTANCE_ID}` });

    // Act
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    // Assert
    expect(await screen.findByText('No modifications')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Modify DB instance' })).toBeDisabled();
    expect(
      screen.getByRole('radio', { name: /^Apply during the next scheduled maintenance window/ }),
    ).toBeChecked();
  });

  it('should turn storage autoscaling off with the current size while a new one is pending', async () => {
    // Arrange
    const user = userEvent.setup();
    const instance = dbInstance({
      allocatedStorage: 20,
      maxAllocatedStorage: 100,
      pendingModifiedValues: { AllocatedStorage: 40 },
    });
    const fetchMock = mockApi({
      ...instanceRoutes(),
      [`GET ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance } },
      [`PATCH ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance } },
    });
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/modify`);
    const autoscaling = await screen.findByRole('checkbox', { name: /Enable storage autoscaling/ });
    expect(autoscaling).toBeChecked();

    // Act
    await user.click(autoscaling);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    const threshold = await screen.findByRole('row', { name: /Maximum storage threshold/ });
    await user.click(screen.getByRole('button', { name: 'Modify DB instance' }));

    // Assert
    expect(threshold).toHaveTextContent('100 GiB');
    expect(threshold).toHaveTextContent('Not enabled');
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${RDS}/db-instances/${INSTANCE_ID}`)).toEqual([
        { applyImmediately: false, maxAllocatedStorage: 20, loaded: expect.anything() },
      ]),
    );
  });

  it('should send only the changed retention, and not the monitoring settings next to it', async () => {
    // Arrange
    const user = userEvent.setup();
    const instance = dbInstance({
      databaseInsightsMode: 'standard',
      performanceInsightsEnabled: true,
      performanceInsightsRetentionPeriod: 7,
    });
    const fetchMock = mockApi({
      ...instanceRoutes(),
      [`GET ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance } },
      [`PATCH ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance } },
    });
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/modify`);
    await user.click(await screen.findByRole('button', { name: /^Retention period/ }));
    await user.click(await screen.findByRole('option', { name: /^1 month/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('button', { name: 'Modify DB instance' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${RDS}/db-instances/${INSTANCE_ID}`)).toEqual([
        {
          applyImmediately: false,
          monitoring: { performanceInsightsRetentionPeriod: 31 },
          loaded: expect.objectContaining({
            monitoring: {
              databaseInsightsMode: 'standard',
              performanceInsightsEnabled: true,
              performanceInsightsRetentionPeriod: 7,
            },
          }),
        },
      ]),
    );
  });

  it('should show the pending values as the current ones, and name them', async () => {
    // Arrange
    const instance = dbInstance({ pendingModifiedValues: { AllocatedStorage: 50 } });
    mockApi({
      ...instanceRoutes(),
      [`GET ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance } },
    });

    // Act
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/modify`);

    // Assert
    expect(
      await screen.findByText('This DB instance has pending modifications'),
    ).toBeInTheDocument();
    expect(screen.getByText('Allocated storage: 50')).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: /^Allocated storage/ })).toHaveValue(50);
  });

  it('should show and send the default groups of a new major version', async () => {
    // Arrange
    const user = userEvent.setup();
    const current = engineVersion(ENGINES.postgres);
    const instance = dbInstance({
      engineVersion: '17.9',
      parameterGroups: [{ name: 'default.postgres17', applyStatus: 'in-sync' }],
      optionGroups: [{ name: 'default:postgres-17', status: 'in-sync' }],
    });
    const fetchMock = mockApi({
      ...instanceRoutes(),
      [`${RDS}/engine-versions?engine=postgres`]: {
        body: {
          versions: [
            {
              ...current,
              version: '17.9',
              majorVersion: '17',
              description: 'PostgreSQL 17.9',
              parameterGroupFamily: 'postgres17',
            },
            current,
          ],
        },
      },
      [`GET ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance } },
      [`PATCH ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance } },
    });
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/modify`);
    await user.click(await screen.findByRole('button', { name: /^DB engine version/ }));
    await user.click(await screen.findByRole('option', { name: /18\.3/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    const row = await screen.findByRole('row', { name: /^Option group/ });
    await user.click(screen.getByRole('button', { name: 'Modify DB instance' }));

    // Assert
    expect(row).toHaveTextContent('default:postgres-17default:postgres-18');
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${RDS}/db-instances/${INSTANCE_ID}`)).toEqual([
        {
          applyImmediately: false,
          engineVersion: '18.3',
          parameterGroupName: 'default.postgres18',
          optionGroupName: 'default:postgres-18',
          loaded: expect.anything(),
        },
      ]),
    );
  });

  it('should keep the own groups when the new major version is taken back', async () => {
    // Arrange
    const user = userEvent.setup();
    const current = engineVersion(ENGINES.postgres);
    const instance = dbInstance({
      engineVersion: '17.9',
      parameterGroups: [{ name: 'lc-own-pg17', applyStatus: 'in-sync' }],
      optionGroups: [{ name: 'lc-own-options17', status: 'in-sync' }],
    });
    const old = {
      ...current,
      version: '17.9',
      majorVersion: '17',
      description: 'PostgreSQL 17.9',
      parameterGroupFamily: 'postgres17',
    };
    const groups = (...names: string[]) =>
      names.map((name) => ({ name, description: null, isDefault: name.startsWith('default') }));
    const fetchMock = mockApi({
      ...instanceRoutes(),
      [`${RDS}/engine-versions?engine=postgres`]: { body: { versions: [old, current] } },
      [`${RDS}/create-options/parameter-groups?family=postgres17`]: {
        body: { parameterGroups: groups('default.postgres17', 'lc-own-pg17') },
      },
      [`${RDS}/create-options/option-groups?engine=postgres&majorVersion=17`]: {
        body: { optionGroups: groups('default:postgres-17', 'lc-own-options17') },
      },
      [`GET ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance } },
      [`PATCH ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance } },
    });
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/modify`);
    const versionField = await screen.findByRole('button', { name: /^DB engine version/ });
    await user.click(versionField);
    await user.click(await screen.findByRole('option', { name: /18\.3/ }));

    // Act
    await user.click(versionField);
    await user.click(await screen.findByRole('option', { name: /17\.9/ }));
    const storage = screen.getByRole('spinbutton', { name: /^Allocated storage/ });
    await user.clear(storage);
    await user.type(storage, '60');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('button', { name: 'Modify DB instance' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${RDS}/db-instances/${INSTANCE_ID}`)).toEqual([
        { applyImmediately: false, allocatedStorage: 60, loaded: expect.anything() },
      ]),
    );
  });

  it('should show the group that an upgraded instance kept from its old major version', async () => {
    // Arrange
    const instance = dbInstance({
      optionGroups: [{ name: 'default:postgres-17', status: 'in-sync' }],
    });
    mockApi({
      ...instanceRoutes(),
      [`GET ${RDS}/db-instances/${INSTANCE_ID}`]: { body: { instance } },
    });

    // Act
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/modify`);

    // Assert
    expect(await screen.findByRole('button', { name: /^Option group/ })).toHaveTextContent(
      'default:postgres-17',
    );
  });

  it('should turn the backups on again for a new window only after it said so', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...instanceRoutes(),
      ...changedElsewhere({
        read: `GET ${RDS}/db-instances/${INSTANCE_ID}`,
        save: `PATCH ${RDS}/db-instances/${INSTANCE_ID}`,
        before: { instance: dbInstance() },
        after: { instance: dbInstance({ backupRetentionPeriod: 0 }) },
        saved: { body: { instance: dbInstance() } },
      }),
    });
    renderApp(`/rds/databases/instances/${INSTANCE_ID}/modify`);
    await user.click(await screen.findByRole('button', { name: /^Backup retention period/ }));
    await user.click(await screen.findByRole('option', { name: '14' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Modify DB instance' }));
    await screen.findByText('The DB instance changed since you opened this page');
    const row = screen.getByRole('row', { name: /^Backup retention period/ });
    await user.click(screen.getByRole('button', { name: 'Modify DB instance' }));

    // Assert
    expect(row).toHaveTextContent('0 days14 days');
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${RDS}/db-instances/${INSTANCE_ID}`)[1]).toEqual(
        {
          applyImmediately: false,
          backupRetentionPeriod: 14,
          loaded: expect.objectContaining({ hasBackups: false }),
        },
      ),
    );
  });

  it('should show the not found state for a missing instance', async () => {
    // Arrange
    mockApi({
      [`GET ${RDS}/db-instances/lc-nope`]: {
        status: 404,
        body: { error: { code: 'DBInstanceNotFoundFault', message: 'not found' } },
      },
    });

    // Act
    renderApp('/rds/databases/instances/lc-nope/modify');

    // Assert
    expect(await screen.findByText('DB instance not found')).toBeInTheDocument();
  });
});

describe('ModifyClusterPage', () => {
  it('should turn on the RDS Data API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...pickerRoutes(),
      [`GET ${RDS}/db-clusters/${CLUSTER_ID}`]: { body: { cluster: dbCluster() } },
      [`GET ${RDS}/db-instances`]: { body: { instances: [writerInstance()] } },
      [`PATCH ${RDS}/db-clusters/${CLUSTER_ID}`]: {
        body: { cluster: dbCluster({ httpEndpointEnabled: true }) },
      },
    });
    renderApp(`/rds/databases/clusters/${CLUSTER_ID}/modify`);
    await screen.findByRole('heading', { level: 1, name: `Modify DB cluster: ${CLUSTER_ID}` });
    expect(screen.getByRole('spinbutton', { name: /Minimum capacity \(ACUs\)/ })).toHaveValue(0.5);
    await user.click(screen.getByRole('checkbox', { name: /Enable the RDS Data API/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('cell', { name: 'RDS Data API' });
    await user.click(screen.getByRole('button', { name: 'Modify cluster' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${RDS}/db-clusters/${CLUSTER_ID}`)).toEqual([
        { applyImmediately: false, enableHttpEndpoint: true, loaded: expect.anything() },
      ]),
    );
  });

  it('should send only the end of the capacity range that changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...pickerRoutes(),
      [`GET ${RDS}/db-clusters/${CLUSTER_ID}`]: { body: { cluster: dbCluster() } },
      [`GET ${RDS}/db-instances`]: { body: { instances: [writerInstance()] } },
      [`PATCH ${RDS}/db-clusters/${CLUSTER_ID}`]: { body: { cluster: dbCluster() } },
    });
    renderApp(`/rds/databases/clusters/${CLUSTER_ID}/modify`);
    const maximum = await screen.findByRole('spinbutton', { name: /Maximum capacity \(ACUs\)/ });
    await user.clear(maximum);
    await user.type(maximum, '16');

    // Act
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('button', { name: 'Modify cluster' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${RDS}/db-clusters/${CLUSTER_ID}`)).toEqual([
        {
          applyImmediately: false,
          serverlessV2Scaling: { maxCapacity: 16 },
          loaded: expect.objectContaining({ capacity: { minCapacity: 0.5, maxCapacity: 2 } }),
        },
      ]),
    );
  });

  it('should save the whole capacity range over the one that somebody else set', async () => {
    // Arrange
    const user = userEvent.setup();
    const elsewhere = { minCapacity: 4, maxCapacity: 32 };
    const fetchMock = mockApi({
      ...pickerRoutes(),
      [`GET ${RDS}/db-instances`]: { body: { instances: [writerInstance()] } },
      ...changedElsewhere({
        read: `GET ${RDS}/db-clusters/${CLUSTER_ID}`,
        save: `PATCH ${RDS}/db-clusters/${CLUSTER_ID}`,
        before: { cluster: dbCluster() },
        after: { cluster: dbCluster({ serverlessV2Scaling: elsewhere }) },
        saved: { body: { cluster: dbCluster() } },
      }),
    });
    renderApp(`/rds/databases/clusters/${CLUSTER_ID}/modify`);
    const maximum = await screen.findByRole('spinbutton', { name: /Maximum capacity \(ACUs\)/ });
    await user.clear(maximum);
    await user.type(maximum, '16');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Modify cluster' }));
    await screen.findByText('The DB cluster changed since you opened this page');
    const row = screen.getByRole('row', { name: /^Capacity range/ });
    await user.click(screen.getByRole('button', { name: 'Modify cluster' }));

    // Assert
    expect(row).toHaveTextContent('4 - 32 ACUs0.5 - 16 ACUs');
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PATCH', `${RDS}/db-clusters/${CLUSTER_ID}`)[1]).toEqual({
        applyImmediately: false,
        serverlessV2Scaling: { minCapacity: 0.5, maxCapacity: 16 },
        loaded: expect.objectContaining({ capacity: elsewhere }),
      }),
    );
  });
});
