import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { createInstance } from '../databases/databases-test-data';
import { API, createExportTask, createSnapshot } from './backups-test-data';

const PAGE = '/rds/snapshots';

function rowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) throw new Error(`No row for ${name}`);
  return row;
}

describe('SnapshotsPage', () => {
  describe('when there are no snapshots', () => {
    it('should show the console empty state with Take snapshot', async () => {
      // Arrange
      mockApi({
        [API.instanceSnapshots]: { body: { snapshots: [] } },
        [API.clusterSnapshots]: { body: { snapshots: [] } },
        [API.instances]: { body: { instances: [] } },
        [API.clusters]: { body: { clusters: [] } },
      });

      // Act
      renderApp(PAGE);

      // Assert
      expect(
        await screen.findByText(
          'No Snapshots found, you can take a snapshot using Take Snapshot button',
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'Snapshots' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /Manual snapshots/ })).toHaveTextContent(
        '(0)',
      );
      expect(screen.getByRole('tab', { name: 'Manual' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Exports in Amazon S3' })).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Filter by manual snapshots')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Take snapshot' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Actions' })).toBeDisabled();
    });
  });

  describe('when there are instance and cluster snapshots', () => {
    const instanceSnapshot = createSnapshot('instance', 'lc-snap');
    const clusterSnapshot = createSnapshot('cluster', 'lc-clsnap', { databaseId: 'lc-gone' });

    function mockSnapshots() {
      return mockApi({
        [API.instanceSnapshots]: { body: { snapshots: [instanceSnapshot] } },
        [API.clusterSnapshots]: { body: { snapshots: [clusterSnapshot] } },
        [API.snapshot('instance', 'lc-snap')]: { body: { snapshot: instanceSnapshot } },
        [API.upgradeTargets('lc-snap')]: { body: { upgradeTargets: [] } },
        [API.instances]: { body: { instances: [createInstance('lc-pg')] } },
        [API.clusters]: { body: { clusters: [] } },
        [`DELETE ${API.snapshot('instance', 'lc-snap')}`]: { status: 204 },
        [`DELETE ${API.snapshot('cluster', 'lc-clsnap')}`]: { status: 204 },
      });
    }

    it('should list both kinds with the console values', async () => {
      // Arrange
      mockSnapshots();

      // Act
      renderApp(PAGE);

      // Assert
      await screen.findByRole('link', { name: 'lc-snap' });
      const instanceRow = within(rowOf('lc-snap'));
      expect(instanceRow.getByRole('link', { name: 'lc-pg' })).toHaveAttribute(
        'href',
        '/rds/databases/instances/lc-pg',
      );
      expect(instanceRow.getByText('Completed')).toBeInTheDocument();
      expect(instanceRow.getByText('Manual')).toBeInTheDocument();
      expect(instanceRow.getByText('20 GiB')).toBeInTheDocument();
      expect(instanceRow.getByText('5433')).toBeInTheDocument();
      expect(instanceRow.getByText('000000000000')).toBeInTheDocument();
      expect(instanceRow.getByText('PostgreSQL')).toBeInTheDocument();
      const clusterRow = within(rowOf('lc-clsnap'));
      // The cluster was deleted, so its name is plain text
      expect(clusterRow.queryByRole('link', { name: 'lc-gone' })).toBeNull();
      expect(clusterRow.getByText('lc-gone')).toBeInTheDocument();
      expect(clusterRow.getByText('Aurora PostgreSQL')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /Manual snapshots/ })).toHaveTextContent(
        '(2)',
      );
    });

    it('should delete the selected snapshots after "delete me"', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSnapshots();
      renderApp(PAGE);
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc-snap' }));
      await user.click(screen.getByRole('checkbox', { name: 'Select lc-clsnap' }));
      await user.click(screen.getByRole('button', { name: 'Actions' }));
      await user.click(screen.getByRole('menuitem', { name: 'Delete snapshot' }));
      const dialog = within(await screen.findByRole('dialog'));
      expect(dialog.getByText('Delete 2 snapshots?')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled();

      // Act
      await user.type(dialog.getByRole('textbox'), 'delete me');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Successfully deleted 2 snapshots.')).toBeInTheDocument();
      const deletes = fetchMock.mock.calls
        .filter(([, init]) => (init as RequestInit | undefined)?.method === 'DELETE')
        .map(([input]) => String(input));
      expect(deletes).toEqual([
        API.snapshot('instance', 'lc-snap'),
        API.snapshot('cluster', 'lc-clsnap'),
      ]);
    });

    it('should offer the single-snapshot actions for one snapshot only', async () => {
      // Arrange
      const user = userEvent.setup();
      mockSnapshots();
      renderApp(PAGE);
      await user.click(await screen.findByRole('checkbox', { name: 'Select lc-snap' }));
      await user.click(screen.getByRole('checkbox', { name: 'Select lc-clsnap' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      expect(screen.getByRole('menuitem', { name: /Copy snapshot/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByRole('menuitem', { name: 'Delete snapshot' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    describe('Upgrade snapshot and Migrate snapshot', () => {
      async function openActions(snapshotName: string) {
        const user = userEvent.setup();
        mockSnapshots();
        renderApp(PAGE);
        await user.click(await screen.findByRole('checkbox', { name: `Select ${snapshotName}` }));
        await user.click(screen.getByRole('button', { name: 'Actions' }));
        return user;
      }

      it('should open the upgrade page of a DB instance snapshot', async () => {
        // Arrange
        const user = await openActions('lc-snap');

        // Act
        await user.click(screen.getByRole('menuitem', { name: 'Upgrade snapshot' }));

        // Assert
        expect(
          await screen.findByRole('heading', { name: 'Upgrade snapshot' }),
        ).toBeInTheDocument();
      });

      it('should open the migrate page of a DB instance snapshot', async () => {
        const user = await openActions('lc-snap');

        await user.click(screen.getByRole('menuitem', { name: 'Migrate snapshot' }));

        expect(
          await screen.findByRole('heading', { name: 'Migrate database' }),
        ).toBeInTheDocument();
      });

      it.each([/Upgrade snapshot/, /Migrate snapshot/])(
        'should be off for a DB cluster snapshot, with the reason: %s',
        async (name) => {
          await openActions('lc-clsnap');

          expect(screen.getByRole('menuitem', { name })).toHaveAttribute('aria-disabled', 'true');
        },
      );
    });
  });

  describe('on the System tab', () => {
    const SYSTEM_ID = 'rds:lc-pg-2026-11-21-08-31';

    function mockSystemSnapshots() {
      const system = createSnapshot('instance', SYSTEM_ID, { snapshotType: 'automated' });
      return mockApi({
        [API.instanceSnapshots]: {
          body: { snapshots: [createSnapshot('instance', 'lc-snap'), system] },
        },
        [API.clusterSnapshots]: { body: { snapshots: [] } },
        [API.snapshot('instance', encodeURIComponent(SYSTEM_ID))]: { body: { snapshot: system } },
        [API.instances]: { body: { instances: [createInstance('lc-pg')] } },
        [API.clusters]: { body: { clusters: [] } },
      });
    }

    it('should list only the snapshots that RDS took itself', async () => {
      // Arrange
      const user = userEvent.setup();
      mockSystemSnapshots();
      renderApp(PAGE);
      expect(await screen.findByRole('link', { name: 'lc-snap' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: SYSTEM_ID })).toBeNull();

      // Act
      await user.click(screen.getByRole('tab', { name: 'System' }));

      // Assert
      expect(await screen.findByRole('link', { name: SYSTEM_ID })).toHaveAttribute(
        'href',
        `/rds/snapshots/instances/${encodeURIComponent(SYSTEM_ID)}`,
      );
      expect(within(rowOf(SYSTEM_ID)).getByText('Automated')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'lc-snap' })).toBeNull();
      expect(screen.getByRole('heading', { level: 2, name: /System snapshots/ })).toHaveTextContent(
        '(1)',
      );
      expect(screen.getByPlaceholderText('Filter by system snapshots')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Take snapshot' })).toBeNull();
    });

    it('should offer a copy but no upgrade and no delete', async () => {
      // Arrange
      const user = userEvent.setup();
      mockSystemSnapshots();
      renderApp(`${PAGE}?tab=system`);
      await user.click(await screen.findByRole('checkbox', { name: `Select ${SYSTEM_ID}` }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      for (const name of [/Upgrade snapshot/, /Delete snapshot/]) {
        expect(screen.getByRole('menuitem', { name })).toHaveAttribute('aria-disabled', 'true');
      }
      await user.click(screen.getByRole('menuitem', { name: 'Copy snapshot' }));
      expect(await screen.findByRole('textbox', { name: 'Source DB snapshot' })).toHaveValue(
        SYSTEM_ID,
      );
    });

    it('should say where system snapshots come from when there are none', async () => {
      // Arrange
      mockApi({
        [API.instanceSnapshots]: { body: { snapshots: [createSnapshot('instance', 'lc-snap')] } },
        [API.clusterSnapshots]: { body: { snapshots: [] } },
        [API.instances]: { body: { instances: [] } },
        [API.clusters]: { body: { clusters: [] } },
      });

      // Act
      renderApp(`${PAGE}?tab=system`);

      // Assert
      expect(await screen.findByText(/^No system snapshots found\./)).toBeInTheDocument();
    });
  });

  describe('on the Exports in Amazon S3 tab', () => {
    it('should list the export tasks', async () => {
      // Arrange
      mockApi({
        [API.exportTasks]: { body: { exportTasks: [createExportTask('lc-export')] } },
        [API.instanceSnapshots]: { body: { snapshots: [] } },
        [API.clusterSnapshots]: { body: { snapshots: [] } },
        [API.instances]: { body: { instances: [] } },
        [API.clusters]: { body: { clusters: [] } },
      });

      // Act
      renderApp(`${PAGE}?tab=exports`);

      // Assert
      expect(await screen.findByText('lc-export')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Exports in Amazon S3' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });
  });
});
