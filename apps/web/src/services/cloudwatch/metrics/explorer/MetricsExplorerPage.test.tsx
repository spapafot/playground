import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cloudwatchApiUrls } from '../../cloudwatch-test-data';

const PAGE_PATH = '/cloudwatch/metrics/explorer';
const NAMESPACE = 'lc-shop';

function latency(api: string, stage: string) {
  return {
    namespace: NAMESPACE,
    metricName: 'Latency',
    dimensions: [
      { name: 'Api', value: api },
      { name: 'Stage', value: stage },
    ],
  };
}

const metrics = [latency('orders', 'prod'), latency('users', 'prod'), latency('carts', 'dev')];

async function choose(user: ReturnType<typeof userEvent.setup>, label: RegExp, option: string) {
  await user.click(screen.getByRole('button', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('MetricsExplorerPage', () => {
  it('should graph a metric from a dimension value, aggregated by and split by dimensions', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.metrics]: { body: { metrics } },
      [`POST ${cloudwatchApiUrls.metricData}`]: {
        body: {
          results: [
            { id: 'split0', label: 'Latency orders', points: [] },
            { id: 'split1', label: 'Latency users', points: [] },
          ],
        },
      },
    });
    renderApp(PAGE_PATH);
    expect(await screen.findByText('Choose a namespace and a metric to graph it.')).toBeVisible();
    // The side nav item's name everywhere: heading, breadcrumb and document title
    expect(screen.getByRole('heading', { level: 1, name: 'Explorer' })).toBeVisible();
    expect(document.title).toBe('Explorer | CloudWatch | us-east-1');

    // Act
    await choose(user, /^Namespace/, NAMESPACE);
    await choose(user, /^Metric name/, 'Latency');
    await choose(user, /^Statistic/, 'Maximum');
    await user.click(screen.getByRole('button', { name: 'Add filter' }));
    await choose(user, /^From Dimension/, 'Stage');
    await choose(user, /^From Value/, 'prod');
    await choose(user, /^Split by/, 'Api');

    // Assert
    expect(await screen.findByText('Api: orders')).toBeVisible();
    expect(screen.getByText('Api: users')).toBeVisible();
    expect(screen.queryByText('Api: carts')).not.toBeInTheDocument();
    const bodies = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData) as {
      queries: { id: string; expression: string }[];
    }[];
    expect(bodies.at(-1)?.queries.map((query) => query.expression)).toEqual([
      `SELECT MAX(Latency) FROM "${NAMESPACE}" WHERE Stage = 'prod' AND Api = 'orders'`,
      `SELECT MAX(Latency) FROM "${NAMESPACE}" WHERE Stage = 'prod' AND Api = 'users'`,
    ]);
  });

  it('should draw one line per value of the aggregate dimension', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.metrics]: { body: { metrics } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [] } },
    });
    renderApp(PAGE_PATH);

    // Act
    await choose(user, /^Namespace/, NAMESPACE);
    await choose(user, /^Metric name/, 'Latency');
    await choose(user, /^Aggregate by/, 'Stage');

    // Assert
    expect(await screen.findByText('Latency (Average)')).toBeVisible();
    const bodies = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData) as {
      queries: { expression: string }[];
    }[];
    expect(bodies.at(-1)?.queries).toEqual([
      expect.objectContaining({
        id: 'all',
        expression: `SELECT AVG(Latency) FROM "${NAMESPACE}" GROUP BY Stage`,
      }),
    ]);
  });

  it('should graph a metric without a split and without list key warnings', async () => {
    // Arrange
    const user = userEvent.setup();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockApi({
      [cloudwatchApiUrls.metrics]: { body: { metrics } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [] } },
    });
    renderApp(PAGE_PATH);

    // Act
    await choose(user, /^Namespace/, NAMESPACE);
    await choose(user, /^Metric name/, 'Latency');

    // Assert
    expect(await screen.findByText('Latency (Average)')).toBeVisible();
    const keyWarnings = consoleError.mock.calls.filter((call) =>
      String(call[0]).includes('unique "key" prop'),
    );
    consoleError.mockRestore();
    expect(keyWarnings).toEqual([]);
  });
});
