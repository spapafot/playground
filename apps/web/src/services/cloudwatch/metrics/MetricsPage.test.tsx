import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createSeries,
  CUSTOM_NAMESPACE,
} from '../cloudwatch-test-data';

const METRICS_PATH = '/cloudwatch/metrics';
const ROOT_SEARCH = 'Filter by any metric, dimension, resource id or account id';

function mockMetricsApi() {
  return mockApi({
    [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
  });
}

describe('MetricsPage', () => {
  it('should show namespace cards with their metric counts and an empty graph', async () => {
    // Arrange
    mockMetricsApi();

    // Act
    renderApp(METRICS_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'Lambda, 2 metrics' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: `${CUSTOM_NAMESPACE}, 2 metrics` })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Browse (4)' })).toBeInTheDocument();
    expect(screen.getByText('Your CloudWatch graph is empty.')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Untitled graph' })).toBeVisible();
  });

  it('should drill into a namespace and graph the selected metric', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi();
    renderApp(METRICS_PATH);

    // Act
    await user.click(await screen.findByRole('link', { name: CUSTOM_NAMESPACE }));
    await user.click(screen.getByRole('link', { name: 'Api' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Latency' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Latency' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Graphed metrics (1)' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: 'Metric namespace path' })).getAllByText('Api'),
    ).not.toHaveLength(0);
    const [request] = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData);
    expect(request).toMatchObject({
      queries: [
        {
          id: 'm0',
          namespace: CUSTOM_NAMESPACE,
          metricName: 'Latency',
          dimensions: [{ name: 'Api', value: 'orders' }],
          stat: 'Average',
          period: 300,
          label: 'Latency',
        },
      ],
    });
  });

  it('should filter the namespaces by any metric field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockMetricsApi();
    renderApp(METRICS_PATH);
    await screen.findByRole('link', { name: 'Lambda' });

    // Act
    await user.type(screen.getByRole('searchbox', { name: ROOT_SEARCH }), 'orders-fn');

    // Assert
    expect(await screen.findByRole('link', { name: 'Lambda, 1 metrics' })).toBeVisible();
    expect(screen.queryByRole('link', { name: CUSTOM_NAMESPACE })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Browse (1)' })).toBeInTheDocument();
  });

  it('should change the statistic of a graphed metric', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi();
    renderApp(METRICS_PATH);
    await user.click(await screen.findByRole('link', { name: CUSTOM_NAMESPACE }));
    await user.click(screen.getByRole('link', { name: 'Api' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Latency' }));

    // Act
    await user.click(screen.getByRole('tab', { name: 'Graphed metrics (1)' }));
    await user.click(screen.getByRole('button', { name: /Statistic of Latency/ }));
    await user.click(await screen.findByRole('option', { name: 'Maximum' }));

    // Assert
    const requests = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData);
    expect(requests.at(-1)).toMatchObject({ queries: [{ stat: 'Maximum' }] });
  });

  it('should show the error with a retry when metrics cannot be listed', async () => {
    mockApi({
      [cloudwatchApiUrls.metrics]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Down') },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    });

    renderApp(METRICS_PATH);

    expect(await screen.findByText('Failed to load metrics')).toBeInTheDocument();
  });
});
