import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import type { AccountSummary } from './dashboard-api';
import { formatCodeStorage } from './DashboardPage';

const DASHBOARD_PATH = '/lambda/dashboard';
const NOW = new Date('2026-12-18T09:00:00.000Z');
const THREE_HOURS_MS = 3 * 3_600_000;
const PERIOD_SECONDS = 60;
const METRICS_URL = `/api/lambda/dashboard/metrics?startTime=${NOW.getTime() - THREE_HOURS_MS}&endTime=${NOW.getTime()}&period=${PERIOD_SECONDS}`;
const ACCOUNT_URL = '/api/lambda/dashboard/account';
const TIMESTAMP = '2026-12-18T08:29:00.000Z';

const account: AccountSummary = {
  functionCount: 4,
  codeStorageBytes: 2458,
  codeStorageLimitBytes: 80_530_636_800,
  concurrentExecutions: 1000,
  unreservedConcurrentExecutions: 900,
};

const METRICS = [
  { id: 'invocations', label: 'Invocations', points: [{ timestamp: TIMESTAMP, value: 7 }] },
  {
    id: 'unreservedConcurrentExecutions',
    label: 'Unreserved concurrent executions',
    points: [{ timestamp: TIMESTAMP, value: 2 }],
  },
];

describe('DashboardPage', () => {
  beforeEach(() => {
    // Only Date is faked: the graphs ask for a window that ends now, and timers must keep running
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should show the Region resources and the account-level metric widgets', async () => {
    // Arrange
    mockApi({
      [ACCOUNT_URL]: { body: { account } },
      [METRICS_URL]: { body: { metrics: METRICS } },
    });

    // Act
    renderApp(DASHBOARD_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: '4' })).toHaveAttribute(
      'href',
      '/lambda/functions',
    );
    expect(screen.getByText('Resources for US East (N. Virginia)')).toBeInTheDocument();
    expect(screen.getByText('2.4 kB (0% of 75 GB)')).toBeInTheDocument();
    expect(screen.getByText('1000')).toBeInTheDocument();
    expect(screen.getByText('900')).toBeInTheDocument();
    const invocations = screen.getByRole('region', { name: 'Invocations' });
    expect(await within(invocations).findByText('Invocations [sum: 7]')).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Unreserved concurrent executions' })).getByText(
        'Unreserved concurrent executions [max: 2]',
      ),
    ).toBeInTheDocument();
  });

  it('should open Create function from the header', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [ACCOUNT_URL]: { body: { account } },
      [METRICS_URL]: { body: { metrics: [] } },
    });
    renderApp(DASHBOARD_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create function' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: /^Create Event Function/ }),
    ).toBeInTheDocument();
  });

  it('should show the error with a Retry button when the account cannot be read', async () => {
    // Arrange
    mockApi({
      [ACCOUNT_URL]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Down') },
      [METRICS_URL]: { body: { metrics: [] } },
    });

    // Act
    renderApp(DASHBOARD_PATH);

    // Assert
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  describe('formatCodeStorage', () => {
    it('should show the used size with its share of the account limit', () => {
      expect(formatCodeStorage({ ...account, codeStorageBytes: 8_053_063_680 })).toBe(
        '7680.0 MB (10% of 75 GB)',
      );
    });

    it('should show only the used size when the limit is unknown', () => {
      expect(formatCodeStorage({ ...account, codeStorageLimitBytes: 0 })).toBe('2.4 kB');
    });
  });
});
