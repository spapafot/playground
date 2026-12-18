import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createDashboardDetail,
  createSeries,
} from '../../cloudwatch-test-data';

const LAMBDA_PATH = '/cloudwatch/dashboards/automatic/AWS%2FLambda';

function mockMetrics(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [cloudwatchApiUrls.dashboards]: { body: { dashboards: [] } },
    [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Invocations')] } },
    ...routes,
  });
}

describe('AutomaticDashboardPage', () => {
  it('should graph each metric of the namespace with a SEARCH expression', async () => {
    // Arrange
    const fetchMock = mockMetrics();

    // Act
    renderApp(LAMBDA_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Lambda' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Invocations: Sum' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Duration: Average' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Move/ })).not.toBeInTheDocument();
    expect(document.title).toBe('Lambda | Dashboards | CloudWatch | us-east-1');
    await waitFor(() => {
      const expressions = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData)
        .flatMap((request) => (request as { queries: { expression?: string }[] }).queries)
        .map((query) => query.expression);
      expect(expressions).toEqual(
        expect.arrayContaining([
          `SEARCH('{"AWS/Lambda","FunctionName"} MetricName="Duration"', 'Average', 300)`,
          `SEARCH('{"AWS/Lambda"} MetricName="Invocations"', 'Sum', 300)`,
        ]),
      );
    });
  });

  it('should save the automatic dashboard as a custom one', async () => {
    // Arrange
    const user = userEvent.setup();
    const saved = createDashboardDetail('Lambda', { widgets: [] });
    const fetchMock = mockMetrics({
      [`POST ${cloudwatchApiUrls.dashboards}`]: { status: 201, body: { dashboard: saved } },
      [cloudwatchApiUrls.dashboard('Lambda')]: { body: { dashboard: saved } },
    });
    renderApp(LAMBDA_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save dashboard as' }));
    const dialog = screen.getByRole('dialog', { name: 'Save dashboard as' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully saved dashboard Lambda.')).toBeVisible();
    const [request] = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.dashboards);
    const sent = request as { name: string; body: string };
    expect(sent.name).toBe('Lambda');
    expect((JSON.parse(sent.body) as { widgets: unknown[] }).widgets).toHaveLength(2);
  });

  it('should show a not-found state for a namespace without metrics', async () => {
    mockMetrics();

    renderApp('/cloudwatch/dashboards/automatic/AWS%2FNothing');

    expect(await screen.findByText('Automatic dashboard not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View automatic dashboards' })).toHaveAttribute(
      'href',
      '/cloudwatch/dashboards?tab=automatic',
    );
  });
});
