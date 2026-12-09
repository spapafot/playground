import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { APP_ID, appPath, appRoutes } from '../hosting/hosting-test-fixtures';
import { dismissAmplifyToast, resetNavbarState } from '../ui';

const METRICS_PATH = appPath('/metrics');

/** The metrics query carries the time window; the stub matches the path without it. */
function mockApiIgnoringQuery(routes: Parameters<typeof mockApi>[0]) {
  const fetchMock = mockApi(routes);
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
    fetchMock(String(input).replace(/\?.*$/, ''), init),
  );
  return fetchMock;
}

describe('MetricsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should draw the five charts for the 3 hour window by default', async () => {
    // Arrange
    const fetchMock = mockApiIgnoringQuery({
      ...appRoutes(),
      [METRICS_PATH]: { body: { metrics: [] } },
    });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/metrics`);

    // Assert
    for (const title of [
      'Requests (sum)',
      'Data transfer (sum)',
      '4xx errors (sum)',
      '5xx errors (sum)',
      'Time to first byte (average)',
    ]) {
      expect(await screen.findByRole('region', { name: title })).toBeInTheDocument();
    }
    const metricsCall = fetchMock.mock.calls.find(([path]) => path === METRICS_PATH);
    expect(metricsCall).toBeDefined();
  });

  it('should ask for the 3 hour window with 1 minute periods', async () => {
    // Arrange
    const fetchMock = mockApi(appRoutes());
    const requested: string[] = [];
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      requested.push(String(input));
      return fetchMock(input, init);
    });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/metrics`);

    // Assert
    await screen.findByText('Failed to load metrics');
    const url = new URL(
      requested.find((path) => path.startsWith(METRICS_PATH)) ?? '',
      'http://localhost',
    );
    const start = Number(url.searchParams.get('startTime'));
    const end = Number(url.searchParams.get('endTime'));
    expect(end - start).toBe(3 * 60 * 60 * 1000);
    expect(url.searchParams.get('period')).toBe('60');
  });
});
