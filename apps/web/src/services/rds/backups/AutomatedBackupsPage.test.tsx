import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { API, createAutomatedBackup } from './backups-test-data';

const PAGE = '/rds/automated-backups';
const ACTIVE = createAutomatedBackup('instance', 'lc-pg');
const ACTIVE_CLUSTER = createAutomatedBackup('cluster', 'lc-apg');
const RETAINED = createAutomatedBackup('instance', 'lc-gone', { status: 'retained' });
const RETAINED_CLUSTER = createAutomatedBackup('cluster', 'lc-gone-cluster', {
  status: 'retained',
});

function mockBackups() {
  return mockApi({
    [API.automatedBackups]: {
      body: { automatedBackups: [ACTIVE, ACTIVE_CLUSTER, RETAINED, RETAINED_CLUSTER] },
    },
    [`DELETE /api/rds/automated-backups/instances/${RETAINED.resourceId}`]: { status: 204 },
    [`DELETE /api/rds/automated-backups/clusters/${RETAINED_CLUSTER.resourceId}`]: { status: 204 },
  });
}

describe('AutomatedBackupsPage', () => {
  it('should show the console empty state on the Current Region tab', async () => {
    // Arrange
    mockApi({ [API.automatedBackups]: { body: { automatedBackups: [] } } });

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByText('No current region backups found')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Automated Backups' })).toBeVisible();
    expect(
      screen.getByRole('heading', { level: 2, name: /Current Region backups/ }),
    ).toHaveTextContent('(0)');
    expect(screen.getByRole('tab', { name: 'Retained' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Replicated' })).toBeNull();
  });

  it('should list the active backups and restore one to a point in time', async () => {
    // Arrange
    const user = userEvent.setup();
    mockBackups();
    renderApp(PAGE);
    const link = await screen.findByRole('link', { name: 'lc-pg' });
    expect(link).toHaveAttribute('href', '/rds/databases/instances/lc-pg');
    expect(screen.getByRole('link', { name: 'lc-apg' })).toBeInTheDocument();
    expect(screen.queryByText('lc-gone')).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'Select lc-pg' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Restore to point in time' }));

    // Assert
    await waitFor(() => expect(document.title).toMatch(/^Restore to point in time \|/));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { level: 1, name: 'Automated Backups' })).toBeNull(),
    );
  });

  it('should delete a retained instance backup after "delete me"', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBackups();
    renderApp(`${PAGE}?tab=retained`);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-gone' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act
    await user.type(dialog.getByRole('textbox'), 'delete me');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Successfully deleted the automated backups of lc-gone.'),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input) === `/api/rds/automated-backups/instances/${RETAINED.resourceId}` &&
          (init as RequestInit | undefined)?.method === 'DELETE',
      ),
    ).toBe(true);
  });

  it('should delete a retained cluster backup', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBackups();
    renderApp(`${PAGE}?tab=retained`);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-gone-cluster' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(/You can't restore the DB cluster from them/)).toBeInTheDocument();

    // Act
    await user.type(dialog.getByRole('textbox'), 'delete me');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Successfully deleted the automated backups of lc-gone-cluster.'),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input) === `/api/rds/automated-backups/clusters/${RETAINED_CLUSTER.resourceId}` &&
          (init as RequestInit | undefined)?.method === 'DELETE',
      ),
    ).toBe(true);
  });
});
