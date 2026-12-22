import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import { createAuroraCluster, createInstance, createRecommendation } from './databases-test-data';

const LIST_PATH = '/rds/databases';
const INSTANCES_API = '/api/rds/db-instances';
const CLUSTERS_API = '/api/rds/db-clusters';

function getRowOf(id: string): HTMLElement {
  const row = screen.getByRole('link', { name: id }).closest('tr');
  if (!row) throw new Error(`No table row for ${id}`);
  return row;
}

describe('DatabasesPage', () => {
  describe('when the emulator has no databases', () => {
    it('should show the console empty state with Create database', async () => {
      // Arrange
      mockApi({
        [INSTANCES_API]: { body: { instances: [] } },
        [CLUSTERS_API]: { body: { clusters: [] } },
      });

      // Act
      renderApp(LIST_PATH);

      // Assert
      expect(await screen.findByText('No resources to display')).toBeInTheDocument();
      expect(screen.getByText('No resources')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /Databases/ })).toHaveTextContent('(0)');
      expect(screen.getByPlaceholderText('Filter by databases')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: 'Create database' }).length).toBeGreaterThan(0);
    });
  });

  describe('when a database is being deleted', () => {
    it('should not ask for its recommendations or pending maintenance', async () => {
      // Arrange
      const deleting = createInstance('lc-gone', { status: 'deleting' });
      const fetchMock = mockApi({
        [INSTANCES_API]: { body: { instances: [deleting] } },
        [CLUSTERS_API]: { body: { clusters: [] } },
      });

      // Act
      renderApp(LIST_PATH);

      // Assert
      await screen.findByRole('link', { name: 'lc-gone' });
      const askedPaths = fetchMock.mock.calls.map(([input]) => String(input));
      expect(askedPaths.filter((path) => path.includes('/lc-gone/'))).toEqual([]);
    });
  });

  describe('when the emulator has a cluster and an instance', () => {
    const { cluster, writer, reader } = createAuroraCluster('lc-apg');
    const postgres = createInstance('lc-pg');

    function mockDatabases() {
      return mockApi({
        [INSTANCES_API]: { body: { instances: [writer, reader, postgres] } },
        [CLUSTERS_API]: { body: { clusters: [cluster] } },
        '/api/rds/db-instances/lc-pg/recommendations': {
          body: {
            recommendations: [
              createRecommendation('a', 'high'),
              createRecommendation('b', 'informational'),
            ],
          },
        },
        '/api/rds/db-instances/lc-pg/pending-maintenance-actions': { body: { actions: [] } },
      });
    }

    it('should nest the members under their cluster with the console roles', async () => {
      // Arrange
      mockDatabases();

      // Act
      renderApp(LIST_PATH);

      // Assert
      await screen.findByRole('link', { name: writer.id });
      const clusterRow = within(getRowOf('lc-apg'));
      expect(clusterRow.getByText('Regional cluster')).toBeInTheDocument();
      expect(clusterRow.getByText('2 instances')).toBeInTheDocument();
      expect(clusterRow.getByText('2 Zones')).toBeInTheDocument();
      expect(within(getRowOf(writer.id)).getByText('Writer instance')).toBeInTheDocument();
      expect(within(getRowOf(reader.id)).getByText('Reader instance')).toBeInTheDocument();
      const postgresRow = within(await screen.findByRole('row', { name: /lc-pg / }));
      expect(postgresRow.getByText('Instance')).toBeInTheDocument();
      expect(postgresRow.getByText('PostgreSQL')).toBeInTheDocument();
      expect(await postgresRow.findByText('1 High, 1 Informational')).toBeInTheDocument();
      expect(postgresRow.getByText('none')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /Databases/ })).toHaveTextContent('(4)');
    });

    it('should show the upgrade rollout order of each database', async () => {
      // Arrange
      mockDatabases();

      // Act
      renderApp(LIST_PATH);

      // Assert
      await screen.findByRole('link', { name: writer.id });
      expect(screen.getByRole('columnheader', { name: /Upgrade rollout order/ })).toBeVisible();
      expect(within(getRowOf('lc-apg')).getByText('Second')).toBeInTheDocument();
      expect(within(getRowOf(writer.id)).getByText('Second')).toBeInTheDocument();
    });

    it('should link each database to its own details page', async () => {
      mockDatabases();

      renderApp(LIST_PATH);

      expect(await screen.findByRole('link', { name: 'lc-apg' })).toHaveAttribute(
        'href',
        '/rds/databases/clusters/lc-apg',
      );
      expect(screen.getByRole('link', { name: 'lc-pg' })).toHaveAttribute(
        'href',
        '/rds/databases/instances/lc-pg',
      );
    });

    it('should enable Modify and Actions only once a database is selected', async () => {
      // Arrange
      const user = userEvent.setup();
      mockDatabases();
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: 'lc-pg' });
      expect(screen.getByRole('button', { name: 'Modify' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Actions' })).toBeDisabled();

      // Act
      await user.click(screen.getByRole('radio', { name: 'Select lc-pg' }));

      // Assert
      expect(screen.getByRole('button', { name: 'Modify' })).toBeEnabled();
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      expect(screen.getByRole('menuitem', { name: 'Stop temporarily' })).toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: 'Promote' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should stop the selected instance after the acknowledgement', async () => {
      // Arrange
      const user = userEvent.setup();
      let status = postgres.status;
      const fetchMock = mockApi({
        [INSTANCES_API]: () => ({ body: { instances: [{ ...postgres, status }] } }),
        [CLUSTERS_API]: lateRoute({ body: { clusters: [] } }),
        'POST /api/rds/db-instances/lc-pg/stop': () => {
          status = 'stopping';
          return { status: 204 };
        },
      });
      renderApp(LIST_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select lc-pg' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Stop temporarily' }));
      const dialog = within(await screen.findByRole('dialog'));
      expect(dialog.getByRole('button', { name: 'Stop temporarily' })).toBeDisabled();

      // Act
      await user.click(
        dialog.getByRole('checkbox', {
          name: 'I acknowledge that the DB instance will restart automatically after 7 days.',
        }),
      );
      await user.click(dialog.getByRole('button', { name: 'Stop temporarily' }));

      // Assert
      expect(await screen.findByText('Stopping lc-pg.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', '/api/rds/db-instances/lc-pg/stop')).toEqual([{}]);
    });

    it('should confirm the delete of an instance that already left the list', async () => {
      // Arrange
      const user = userEvent.setup();
      let isDeleted = false;
      const fetchMock = mockApi({
        [INSTANCES_API]: () => ({ body: { instances: isDeleted ? [] : [postgres] } }),
        // The instances drop the row while the clusters are still being read again
        [CLUSTERS_API]: lateRoute({ body: { clusters: [] } }),
        'DELETE /api/rds/db-instances/lc-pg': () => {
          isDeleted = true;
          return { status: 204 };
        },
      });
      renderApp(LIST_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select lc-pg' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog'));

      // Act
      await user.click(
        dialog.getByRole('checkbox', { name: /I acknowledge that upon instance deletion/ }),
      );
      await user.type(dialog.getByPlaceholderText('delete me'), 'delete me');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Deleting lc-pg.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', '/api/rds/db-instances/lc-pg')).toHaveLength(1);
      expect(await screen.findByText('No resources to display')).toBeInTheDocument();
    });

    it('should list every database at the top level when Group resources is off', async () => {
      const user = userEvent.setup();
      mockDatabases();
      renderApp(LIST_PATH);
      await screen.findByRole('link', { name: writer.id });

      await user.click(screen.getByRole('checkbox', { name: 'Group resources' }));

      expect(screen.queryByRole('button', { name: /collapse/i })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: reader.id })).toBeInTheDocument();
    });
  });
});
