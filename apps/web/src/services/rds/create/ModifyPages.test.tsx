import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  dbCluster,
  dbInstance,
  pickerRoutes,
  RDS,
  VALID_STORAGE,
  writerInstance,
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
        { applyImmediately: true, instanceClass: 'db.t4g.small' },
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
        { applyImmediately: false, monitoring: { performanceInsightsRetentionPeriod: 31 } },
      ]),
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
        { applyImmediately: false, enableHttpEndpoint: true },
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
        { applyImmediately: false, serverlessV2Scaling: { maxCapacity: 16 } },
      ]),
    );
  });
});
