import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { API, DASHBOARD } from './operations-test-data';

describe('Dashboard', () => {
  it('should show the service overview counters as links to their lists', async () => {
    // Arrange
    mockApi({ [API.dashboard]: { body: { dashboard: DASHBOARD } } });

    // Act
    renderApp('/rds/dashboard');

    // Assert
    expect(await screen.findByRole('link', { name: 'DB instances: 2' })).toHaveAttribute(
      'href',
      '/rds/databases',
    );
    expect(screen.getByRole('link', { name: 'DB clusters: 1' })).toHaveAttribute(
      'href',
      '/rds/databases',
    );
    expect(screen.getByRole('link', { name: 'Snapshots: 3' })).toHaveAttribute(
      'href',
      '/rds/snapshots',
    );
    expect(screen.getByRole('link', { name: 'Recent events: 4' })).toHaveAttribute(
      'href',
      '/rds/events',
    );
    expect(
      screen.getByText('Viewing data from US East (N. Virginia) (us-east-1) Region.'),
    ).toBeInTheDocument();
  });

  it('should offer only the full configuration create card', async () => {
    mockApi({ [API.dashboard]: { body: { dashboard: DASHBOARD } } });

    renderApp('/rds/dashboard');

    expect(
      await screen.findByRole('heading', { name: /Welcome to Aurora and RDS/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Create with full configuration')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled();
    expect(screen.queryByText(/express configuration/)).not.toBeInTheDocument();
    expect(screen.queryByText('Restore from S3')).not.toBeInTheDocument();
  });

  it('should list the account quotas from View service quota', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [API.dashboard]: { body: { dashboard: DASHBOARD } } });
    renderApp('/rds/dashboard');

    // Act
    await user.click(await screen.findByRole('button', { name: 'View service quota' }));

    // Assert
    const dialog = screen.getByRole('dialog', { name: 'Service quotas' });
    const row = within(dialog).getByRole('row', { name: /DBInstances/ });
    expect(within(row).getByText('2')).toBeInTheDocument();
    expect(within(row).getByText('40')).toBeInTheDocument();
  });

  it('should report a failed load with Retry', async () => {
    mockApi({
      [API.dashboard]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Unreachable.') },
    });

    renderApp('/rds/dashboard');

    expect(await screen.findByText('Failed to load service overview')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
