import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cloudwatchApiUrls, createDashboardDetail, createSeries } from '../../cloudwatch-test-data';

const DASHBOARD_NAME = 'fleet';
const DASHBOARD_PATH = `/cloudwatch/dashboards/${DASHBOARD_NAME}`;
const lambdaMetrics = ['orders', 'payments'].map((functionName) => ({
  namespace: 'AWS/Lambda',
  metricName: 'Invocations',
  dimensions: [{ name: 'FunctionName', value: functionName }],
}));
const explorerWidget = {
  type: 'explorer',
  x: 0,
  y: 0,
  width: 24,
  height: 8,
  properties: {
    title: 'Functions',
    metrics: [{ metricName: 'Invocations', resourceType: 'AWS::Lambda::Function', stat: 'Sum' }],
    labels: [],
  },
};

interface MetricDataBody {
  queries: { expression?: string }[];
}

function mockExplorerApi(widgets: unknown[]) {
  return mockApi({
    [cloudwatchApiUrls.metrics]: { body: { metrics: lambdaMetrics } },
    [cloudwatchApiUrls.dashboard(DASHBOARD_NAME)]: {
      body: { dashboard: createDashboardDetail(DASHBOARD_NAME, { widgets }) },
    },
    [`PUT ${cloudwatchApiUrls.dashboard(DASHBOARD_NAME)}`]: { body: { validationMessages: [] } },
    [`POST ${cloudwatchApiUrls.metricData}`]: {
      body: { results: [createSeries('Invocations orders')] },
    },
  });
}

describe('Explorer widgets', () => {
  it('should graph an explorer widget with a Metrics Insights query per resource', async () => {
    // Arrange
    const fetchMock = mockExplorerApi([explorerWidget]);

    // Act
    renderApp(DASHBOARD_PATH);

    // Assert
    await waitFor(() =>
      expect(
        (getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData) as MetricDataBody[])
          .flatMap((body) => body.queries)
          .map((query) => query.expression),
      ).toContain(
        'SELECT SUM(Invocations) FROM SCHEMA("AWS/Lambda", FunctionName) GROUP BY FunctionName',
      ),
    );
    expect(screen.getByRole('listitem', { name: 'Functions' })).toBeInTheDocument();
  });

  it('should say in the widget that a tag filter finds no metrics', async () => {
    const tagged = {
      ...explorerWidget,
      properties: { ...explorerWidget.properties, labels: [{ key: 'Team', value: 'billing' }] },
    };
    mockExplorerApi([tagged]);

    renderApp(DASHBOARD_PATH);

    expect(await screen.findByText(/No metrics match Team\./)).toBeInTheDocument();
  });

  it('should add an explorer widget from Add widget', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockExplorerApi([]);
    renderApp(DASHBOARD_PATH);
    await screen.findByText('This dashboard is empty');

    // Act
    await user.click(screen.getAllByRole('button', { name: 'Add widget' })[0] as HTMLElement);
    const chooser = await screen.findByRole('dialog', { name: 'Add widget' });
    await user.click(within(chooser).getByText('Explorer'));
    await user.click(within(chooser).getByRole('button', { name: 'Next' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add explorer widget' });
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    expect(within(dialog).getByText('Choose a resource type.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /Resource type/ }));
    await user.click(await screen.findByRole('option', { name: /Lambda functions/ }));
    await user.click(within(dialog).getByRole('button', { name: /Metrics/ }));
    await user.click(await screen.findByRole('option', { name: 'Invocations' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() =>
      expect(
        getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.dashboard(DASHBOARD_NAME)),
      ).toHaveLength(1),
    );
    const [request] = getRequestBodies(
      fetchMock,
      'PUT',
      cloudwatchApiUrls.dashboard(DASHBOARD_NAME),
    ) as {
      body: string;
    }[];
    const saved = JSON.parse(request?.body ?? '{}') as {
      widgets: { type: string; properties: unknown }[];
    };
    expect(saved.widgets[0]).toMatchObject({
      type: 'explorer',
      properties: {
        metrics: [
          { metricName: 'Invocations', resourceType: 'AWS::Lambda::Function', stat: 'Average' },
        ],
        labels: [],
        title: 'Explorer',
        widgetOptions: { view: 'timeSeries', stacked: false, widgetsPerRow: 2 },
      },
    });
  });
});
