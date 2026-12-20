import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { createHttpApiDetail, createHttpStage } from '../apigateway-test-data';

const api = createHttpApiDetail();
const API_PATH = `/api/apigateway/http-apis/${api.id}`;
const NOW = new Date('2026-12-19T09:00:00.000Z');
const HOUR_MS = 3_600_000;
const ONE_MINUTE = 60;
const FIVE_MINUTES = 300;

function metricsUrl(hours: number, period: number): string {
  const startTime = NOW.getTime() - hours * HOUR_MS;
  return `${API_PATH}/stages/%24default/metrics?startTime=${startTime}&endTime=${NOW.getTime()}&period=${period}`;
}

const metrics = [
  { id: 'count', label: 'Count', points: [{ timestamp: '2026-12-19T08:30:00.000Z', value: 3 }] },
  { id: 'latency', label: 'Latency', points: [] },
];

function mockMetricsApi() {
  return mockApi({
    [API_PATH]: { body: { api } },
    [`${API_PATH}/stages`]: { body: { stages: [createHttpStage()] } },
    [metricsUrl(3, ONE_MINUTE)]: { body: { metrics } },
    [metricsUrl(12, FIVE_MINUTES)]: { body: { metrics: [] } },
  });
}

describe('Stage metrics on the Metrics page', () => {
  beforeEach(() => {
    // Only Date is faked: the graphs ask for a window that ends now
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should graph the stage metrics of the last 3 hours', async () => {
    // Arrange
    mockMetricsApi();

    // Act
    renderApp(`/apigateway/apis/http/${api.id}/metrics`);

    // Assert
    expect(await screen.findByRole('heading', { name: 'Stage metrics' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Count (sum)' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Data processed (sum)' })).toBeInTheDocument();
    expect(await screen.findAllByText('Count')).not.toHaveLength(0);
  });

  it('should read a longer window when another range is chosen', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi();
    renderApp(`/apigateway/apis/http/${api.id}/metrics`);
    await screen.findByRole('heading', { name: 'Stage metrics' });

    // Act
    await user.click(screen.getByRole('button', { name: '12h' }));

    // Assert
    await vi.waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(
        metricsUrl(12, FIVE_MINUTES),
      ),
    );
  });
});
