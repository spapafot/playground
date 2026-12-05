import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { API, createExportTask } from './backups-test-data';

const PAGE = '/rds/exports';

function rowOf(name: string): HTMLElement {
  const row = screen.getByText(name).closest('tr');
  if (!row) throw new Error(`No row for ${name}`);
  return row;
}

describe('ExportsPage', () => {
  it('should show the console empty state', async () => {
    // Arrange
    mockApi({ [API.exportTasks]: { body: { exportTasks: [] } } });

    // Act
    renderApp(PAGE);

    // Assert
    expect(
      await screen.findByText('No exports created, create an export from a specific snapshot'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: /Exports In Amazon S3/ }),
    ).toHaveTextContent('(0)');
    expect(screen.getByPlaceholderText('Filter exports in Amazon S3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });

  it('should link each export to its S3 folder and its source snapshot', async () => {
    // Arrange
    mockApi({
      [API.exportTasks]: {
        body: {
          exportTasks: [
            createExportTask('lc-export', { s3Prefix: 'exports/daily' }),
            createExportTask('lc-failed', {
              status: 'FAILED',
              failureCause: 'The IAM role is missing permissions.',
            }),
          ],
        },
      },
    });

    // Act
    renderApp(PAGE);

    // Assert
    const row = within(await waitFor(() => rowOf('lc-export')));
    expect(row.getByRole('link', { name: 'lc-bucket' })).toHaveAttribute(
      'href',
      `/s3/buckets/lc-bucket?prefix=${encodeURIComponent('exports/daily/lc-export/')}`,
    );
    expect(row.getByRole('link', { name: 'lc-snap' })).toHaveAttribute(
      'href',
      '/rds/snapshots/instances/lc-snap',
    );
    expect(row.getByText('Complete')).toBeInTheDocument();
    expect(row.getByText('Snapshot')).toBeInTheDocument();
    const failedRow = within(rowOf('lc-failed'));
    expect(failedRow.getByText('Failed')).toBeInTheDocument();
    expect(failedRow.getByText('The IAM role is missing permissions.')).toBeInTheDocument();
  });

  it('should cancel a running export and not a finished one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API.exportTasks]: {
        body: {
          exportTasks: [
            createExportTask('lc-running', { status: 'IN_PROGRESS', taskEndTime: null }),
            createExportTask('lc-done'),
          ],
        },
      },
      [`POST ${API.exportTasks}/lc-running/cancel`]: { status: 204 },
    });
    renderApp(PAGE);
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-done' }));
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'Select lc-done' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select lc-running' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Cancel export?' }));
    await user.click(dialog.getByRole('button', { name: 'Cancel export' }));

    // Assert
    expect(await screen.findByText('Canceling export lc-running.')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) =>
          String(input) === `${API.exportTasks}/lc-running/cancel` &&
          (init as RequestInit | undefined)?.method === 'POST',
      ),
    ).toBe(true);
  });
});
