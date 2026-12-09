import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { APP_ID, appPath, appRoutes } from '../hosting/hosting-test-fixtures';
import { dismissAmplifyToast, resetNavbarState } from '../ui';

const ACCESS_LOGS_PATH = appPath('/access-logs');
const DOMAINS_PATH = appPath('/domains');
const DEFAULT_DOMAIN = '127.0.0.1:9297';

const ENTRIES = [
  {
    date: '2026-12-09',
    time: '10:00:00',
    hostHeader: 'main.example.com',
    status: '200',
    userAgent: 'curl/8.0',
  },
  {
    date: '2026-12-09',
    time: '10:05:00',
    hostHeader: 'main.example.com',
    status: '404',
    userAgent: 'Mozilla/5.0',
  },
];

describe('AccessLogsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should show the unsupported state when the emulator lacks GenerateAccessLogs', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [DOMAINS_PATH]: { body: { domains: [] } },
      [`POST ${ACCESS_LOGS_PATH}`]: {
        status: 501,
        body: errorBody('UNSUPPORTED', 'GenerateAccessLogs is not implemented'),
      },
    });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/access-logs`);

    // Assert
    expect(await screen.findByText('Not supported by the emulator')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: `Access logs - ${DEFAULT_DOMAIN}` }),
    ).toBeInTheDocument();
  });

  it('should list the entries for the default domain and filter them by search', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [DOMAINS_PATH]: { body: { domains: [] } },
      [`POST ${ACCESS_LOGS_PATH}`]: { body: { accessLogs: ENTRIES, csv: 'csv' } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/access-logs`);
    const table = await screen.findByRole('table', { name: 'Access logs' });
    await within(table).findByText('curl/8.0');

    // Act
    await user.type(screen.getByLabelText('search-domain-access-log'), 'mozilla');

    // Assert
    expect(within(table).queryByText('curl/8.0')).not.toBeInTheDocument();
    expect(within(table).getByText('Mozilla/5.0')).toBeInTheDocument();
    const [body] = getRequestBodies(fetchMock, 'POST', ACCESS_LOGS_PATH) as {
      domainName: string;
      startTime: string;
      endTime: string;
    }[];
    expect(body?.domainName).toBe(DEFAULT_DOMAIN);
    expect(Date.parse(body?.endTime ?? '') - Date.parse(body?.startTime ?? '')).toBe(3_600_000);
  });

  it('should refuse a time range that ends before it starts', async () => {
    // Arrange
    mockApi({
      ...appRoutes(),
      [DOMAINS_PATH]: { body: { domains: [] } },
      [`POST ${ACCESS_LOGS_PATH}`]: { body: { accessLogs: [], csv: '' } },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/access-logs`);
    await user.click(await screen.findByRole('button', { name: 'Edit time range' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit time range' });

    // Act
    const endDate = within(dialog).getByLabelText('End date');
    await user.clear(endDate);
    await user.type(endDate, '2020-01-01');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    // Assert
    expect(within(dialog).getByText('The end must be after the start.')).toBeInTheDocument();
  });
});
