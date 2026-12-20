import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createSeries,
  CUSTOM_NAMESPACE,
} from '../cloudwatch-test-data';

const METRICS_PATH = '/cloudwatch/metrics';
const METRIC_UNITS_URL = '/api/cloudwatch/metric-units';
const POLICY_URL = '/api/lambda/functions/orders-source/policy';
const STATEMENTS_URL = `${POLICY_URL}/statements`;

interface MetricDataBody {
  queries: Record<string, unknown>[];
}

function mockMetricsApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
    [`POST ${METRIC_UNITS_URL}`]: { body: { units: [null] } },
    ...overrides,
  });
}

function lastQueries(fetchMock: ReturnType<typeof mockApi>): Record<string, unknown>[] {
  const requests = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData);
  return (requests.at(-1) as MetricDataBody | undefined)?.queries ?? [];
}

async function graphLatency(user: UserEvent): Promise<void> {
  await user.click(await screen.findByRole('link', { name: CUSTOM_NAMESPACE }));
  await user.click(screen.getByRole('link', { name: 'Api' }));
  await user.click(await screen.findByRole('checkbox', { name: 'Latency' }));
}

describe('Classic metrics', () => {
  it('should add a math expression over the graphed metrics from Add math', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi();
    renderApp(METRICS_PATH);
    await graphLatency(user);
    await user.click(screen.getByRole('tab', { name: 'Graphed metrics (1)' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add math' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sum of all metrics: SUM' }));

    // Assert
    expect(await screen.findByRole('tab', { name: 'Graphed metrics (2)' })).toBeInTheDocument();
    await waitFor(() =>
      expect(lastQueries(fetchMock)).toEqual([
        expect.objectContaining({ id: 'e1', expression: 'SUM(METRICS())' }),
        expect.objectContaining({ id: 'm1', metricName: 'Latency', returnData: true }),
      ]),
    );
    expect(screen.getByText('SUM(METRICS())')).toBeVisible();
  });

  it('should rename an expression in place and hide a metric with its toggle', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi();
    renderApp(METRICS_PATH);
    await graphLatency(user);
    await user.click(screen.getByRole('tab', { name: 'Graphed metrics (1)' }));
    await user.click(screen.getByRole('button', { name: 'Add math' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Start with empty expression' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Edit Details of e1' }));
    await user.type(screen.getByRole('textbox', { name: 'Expression of e1' }), 'm1 * 2');
    await user.click(screen.getByRole('button', { name: 'Submit edit' }));
    await user.click(screen.getByRole('checkbox', { name: 'Show Latency' }));

    // Assert
    await waitFor(() =>
      expect(lastQueries(fetchMock)).toEqual([
        expect.objectContaining({ id: 'e1', expression: 'm1 * 2' }),
        expect.objectContaining({ id: 'm1', returnData: false }),
      ]),
    );
  });

  it('should graph a Metrics Insights query written in the editor', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi();
    const sql = `SELECT MAX(Latency) FROM "${CUSTOM_NAMESPACE}" GROUP BY Api`;
    renderApp(METRICS_PATH);
    await user.click(await screen.findByRole('tab', { name: 'Graphed metrics' }));
    await user.click(screen.getByRole('button', { name: 'Add query' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Metrics Insights query' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Metrics Insights query' });
    await user.click(within(dialog).getByRole('button', { name: 'Editor' }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add query' }));
    await within(dialog).findByText('Enter a query.');
    fireEvent.change(within(dialog).getByLabelText('SQL query'), { target: { value: sql } });
    await user.type(within(dialog).getByRole('textbox', { name: 'Query label' }), 'Slowest');
    await user.click(within(dialog).getByRole('button', { name: 'Add query' }));

    // Assert
    await waitFor(() =>
      expect(lastQueries(fetchMock)).toEqual([
        { id: 'e1', expression: sql, label: 'Slowest', returnData: true, period: 300 },
      ]),
    );
  });

  it('should graph the open dimension set as a SEARCH expression', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi();
    renderApp(METRICS_PATH);
    await user.click(await screen.findByRole('link', { name: CUSTOM_NAMESPACE }));
    await user.click(screen.getByRole('link', { name: 'Api' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Graph search' }));

    // Assert
    expect(await screen.findByRole('tab', { name: 'Graphed metrics (1)' })).toBeInTheDocument();
    await waitFor(() =>
      expect(lastQueries(fetchMock)).toEqual([
        expect.objectContaining({
          id: 'e1',
          expression: `SEARCH('{"${CUSTOM_NAMESPACE}","Api"}', 'Average', 300)`,
        }),
      ]),
    );
  });

  it('should graph the open view with SQL from the filled-in builder', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi();
    renderApp(METRICS_PATH);
    await user.click(await screen.findByRole('link', { name: 'Lambda' }));
    await user.click(screen.getByRole('link', { name: 'By Function Name' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Graph with SQL' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add Metrics Insights query' });
    await user.click(within(dialog).getByRole('button', { name: 'Add query' }));

    // Assert
    await waitFor(() =>
      expect(lastQueries(fetchMock)).toEqual([
        expect.objectContaining({
          expression: 'SELECT AVG(Duration) FROM "AWS/Lambda" GROUP BY FunctionName',
          period: 300,
        }),
      ]),
    );
  });

  it('should draw the latest values when the graph type is Number', async () => {
    // Arrange
    const user = userEvent.setup();
    mockMetricsApi();
    renderApp(METRICS_PATH);
    await graphLatency(user);

    // Act
    await user.click(screen.getByRole('tab', { name: 'Options' }));
    await user.click(screen.getByRole('radio', { name: /^Number/ }));

    // Assert
    expect(await screen.findByText('15')).toBeVisible();
  });

  it('should show the shared unit on the y axis until a label replaces it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi({
      [`POST ${METRIC_UNITS_URL}`]: { body: { units: ['Milliseconds'] } },
    });
    renderApp(METRICS_PATH);

    // Act
    await graphLatency(user);
    const unit = await screen.findByText('Milliseconds');
    await user.click(screen.getByRole('tab', { name: 'Options' }));
    await user.type(screen.getByRole('textbox', { name: 'Left Y axis label' }), 'Response time');

    // Assert
    expect(unit).toBeInTheDocument();
    expect(await screen.findByText('Response time')).toBeInTheDocument();
    expect(screen.queryByText('Milliseconds')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', METRIC_UNITS_URL)[0]).toMatchObject({
      metrics: [{ namespace: CUSTOM_NAMESPACE, metricName: 'Latency' }],
    });
  });

  it('should replace the graph with its edited source and refuse invalid JSON', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi();
    const source = JSON.stringify({
      metrics: [[{ expression: 'TIME_SERIES(5)', id: 'five', label: 'Five' }]],
      view: 'timeSeries',
    });
    renderApp(METRICS_PATH);
    await user.click(await screen.findByRole('tab', { name: 'Source' }));
    const editor = screen.getByLabelText('Graph source');

    // Act
    fireEvent.change(editor, { target: { value: '{' } });
    await user.click(screen.getByRole('button', { name: 'Update graph' }));
    await screen.findByText('The source is not valid JSON.');
    fireEvent.change(editor, { target: { value: source } });
    await user.click(screen.getByRole('button', { name: 'Update graph' }));

    // Assert
    await waitFor(() =>
      expect(lastQueries(fetchMock)).toEqual([
        expect.objectContaining({ id: 'five', expression: 'TIME_SERIES(5)', label: 'Five' }),
      ]),
    );
    expect(screen.getByRole('tab', { name: 'Graphed metrics (1)' })).toBeInTheDocument();
  });

  it('should graph a custom absolute range in UTC', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi();
    renderApp(METRICS_PATH);
    await graphLatency(user);

    // Act
    await user.click(screen.getByRole('button', { name: /^Custom time range/ }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.type(dialog.getByLabelText('Start date'), '2026/12/18');
    await user.type(dialog.getByLabelText('Start time'), '10:00:00');
    await user.type(dialog.getByLabelText('End date'), '2026/12/18');
    await user.type(dialog.getByLabelText('End time'), '11:30:00');
    await user.click(dialog.getByRole('button', { name: 'Apply' }));

    // Assert
    await waitFor(() =>
      expect(
        getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData).at(-1),
      ).toMatchObject({
        startTime: '2026-12-18T10:00:00.000Z',
        endTime: '2026-12-18T11:30:00.000Z',
      }),
    );
  });

  it('should let CloudWatch invoke a Lambda data source and graph its query', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockMetricsApi({
      '/api/lambda/functions': { body: { functions: [] } },
      [`GET ${POLICY_URL}`]: {
        body: { policy: { document: null, statements: [], revisionId: null } },
      },
      [`POST ${STATEMENTS_URL}`]: { status: 201, body: { statement: {} } },
      [`POST ${cloudwatchApiUrls.metricData}`]: {
        body: {
          results: [
            {
              id: 'e1',
              label: 'e1',
              points: [],
              messages: ['One or more data points were dropped'],
            },
          ],
        },
      },
    });
    renderApp(METRICS_PATH);
    await user.click(await screen.findByRole('tab', { name: 'Multi source query' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Graph query' }));
    await screen.findByText('Choose a Lambda function.');
    await user.type(screen.getByRole('combobox', { name: 'Data source' }), 'orders-source');
    await user.click(screen.getByRole('button', { name: 'Add argument' }));
    await user.type(screen.getByRole('textbox', { name: 'Value of argument 1' }), 'orders');
    await user.click(screen.getByRole('button', { name: 'Graph query' }));

    // Assert
    await waitFor(() =>
      expect(lastQueries(fetchMock)).toEqual([
        expect.objectContaining({ expression: "LAMBDA('orders-source', 'orders')", period: 300 }),
      ]),
    );
    expect(getRequestBodies(fetchMock, 'POST', STATEMENTS_URL)).toEqual([
      {
        statementId: 'playground-cloudwatch-data-source',
        principal: 'lambda.datasource.cloudwatch.amazonaws.com',
        action: 'lambda:InvokeFunction',
      },
    ]);
    expect(await screen.findByText('e1: One or more data points were dropped')).toBeVisible();
  });
});
