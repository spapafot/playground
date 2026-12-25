import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createIntegration } from '../connections/connections-test-data';
import { createAccountRecommendation } from '../operations/operations-test-data';
import { createAuroraCluster } from './databases-test-data';

const CLUSTER_ID = 'lc-apg';
const DETAILS_PATH = `/rds/databases/clusters/${CLUSTER_ID}`;
const CLUSTER_API = `/api/rds/db-clusters/${CLUSTER_ID}`;
const { cluster, writer, reader } = createAuroraCluster(CLUSTER_ID);

function mockCluster(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${CLUSTER_API}`]: { body: { cluster } },
    '/api/rds/db-instances': { body: { instances: [reader, writer] } },
    [`${CLUSTER_API}/endpoints`]: {
      body: {
        endpoints: [
          {
            id: null,
            type: 'WRITER',
            customType: null,
            status: 'available',
            address: '127.0.0.1',
            port: 9304,
          },
          {
            id: null,
            type: 'READER',
            customType: null,
            status: 'available',
            address: '127.0.0.1',
            port: 9304,
          },
        ],
      },
    },
    ...routes,
  });
}

describe('ClusterDetailsPage', () => {
  it('should show the writer and reader endpoints and the member instances', async () => {
    // Arrange
    mockCluster();

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByRole('heading', { name: 'Summary' })).toBeInTheDocument();
    expect(screen.getByText('Regional cluster')).toBeInTheDocument();
    const endpoints = within(await screen.findByRole('table', { name: /Endpoints/ }));
    expect(await endpoints.findByText('Writer')).toBeInTheDocument();
    expect(endpoints.getByText('Reader')).toBeInTheDocument();
    expect(endpoints.getAllByText('9304')).toHaveLength(2);
    const members = within(screen.getByRole('table', { name: /DB instances/ }));
    const memberLinks = members.getAllByRole('link').map((link) => link.textContent);
    expect(memberLinks).toEqual([writer.id, reader.id]);
    expect(members.getByText('Writer instance')).toBeInTheDocument();
    expect(
      screen.getByText(
        'psql "host=127.0.0.1 port=9304 dbname=postgres user=postgres sslmode=require"',
      ),
    ).toBeInTheDocument();
  });

  it('should have the integrations and the recommendations of the cluster on tabs', async () => {
    // Arrange
    const user = userEvent.setup();
    mockCluster({
      '/api/rds/integrations': {
        body: { integrations: [createIntegration('lc-own', { sourceArn: cluster.arn })] },
      },
      '/api/rds/recommendations': {
        body: {
          recommendations: [
            createAccountRecommendation('own', { resource: { kind: 'cluster', id: CLUSTER_ID } }),
          ],
        },
      },
    });
    renderApp(`${DETAILS_PATH}?tab=zero-etl`);
    expect(await screen.findByRole('link', { name: 'lc-own' })).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('tab', { name: 'Recommendations' }));

    // Assert
    expect(await screen.findByText('Deletion protection is turned off.')).toBeInTheDocument();
  });

  it('should offer no Reboot and fail the cluster over', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCluster({ [`POST ${CLUSTER_API}/failover`]: { status: 204 } });
    renderApp(DETAILS_PATH);
    await screen.findByRole('heading', { name: 'Summary' });
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    expect(screen.queryByRole('menuitem', { name: 'Reboot' })).not.toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('menuitem', { name: 'Failover' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Failover' }),
    );

    // Assert
    expect(await screen.findByText('Failing over lc-apg.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${CLUSTER_API}/failover`)).toEqual([{}]);
  });

  it('should delete the cluster with its instances without offering to retain backups', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockCluster({ [`DELETE ${CLUSTER_API}`]: { status: 204 } });
    renderApp(DETAILS_PATH);
    await screen.findByRole('heading', { name: 'Summary' });
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      dialog.getByText(
        `Deleting the cluster also deletes its DB instances: ${writer.id}, ${reader.id}.`,
      ),
    ).toBeInTheDocument();

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Create final snapshot/ }));
    // The emulator never keeps a retained cluster backup, so the option is not offered
    expect(dialog.queryByRole('checkbox', { name: /Retain automated backups/ })).toBeNull();
    await user.click(
      dialog.getByRole('checkbox', { name: /I acknowledge that upon cluster deletion/ }),
    );
    await user.type(dialog.getByPlaceholderText('delete me'), 'delete me');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Deleting lc-apg.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', CLUSTER_API)).toEqual([
      { deleteAutomatedBackups: true },
    ]);
  });

  it('should stop the cluster temporarily', async () => {
    const user = userEvent.setup();
    const fetchMock = mockCluster({ [`POST ${CLUSTER_API}/stop`]: { status: 204 } });
    renderApp(DETAILS_PATH);
    await screen.findByRole('heading', { name: 'Summary' });
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Stop temporarily' }));
    const dialog = within(await screen.findByRole('dialog'));

    await user.click(dialog.getByRole('checkbox', { name: /I acknowledge that the DB cluster/ }));
    await user.click(dialog.getByRole('button', { name: 'Stop temporarily' }));

    expect(await screen.findByText('Stopping lc-apg.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${CLUSTER_API}/stop`)).toEqual([undefined]);
  });
});
