import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createDashboardDetail,
  createSeries,
  CUSTOM_NAMESPACE,
} from '../cloudwatch-test-data';

const DASHBOARD_NAME = 'orders';
const DASHBOARD_PATH = `/cloudwatch/dashboards/${DASHBOARD_NAME}`;

const logWidget = {
  type: 'log',
  x: 12,
  y: 0,
  width: 12,
  height: 6,
  properties: { title: 'Error logs', query: "SOURCE '/aws/lambda/orders' | fields @message" },
};
const storedBody = {
  start: '-PT6H',
  widgets: [
    { type: 'text', x: 0, y: 0, width: 12, height: 2, properties: { markdown: '# Orders team' } },
    logWidget,
  ],
};

function mockDashboardApi() {
  return mockApi({
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    [cloudwatchApiUrls.dashboard(DASHBOARD_NAME)]: {
      body: { dashboard: createDashboardDetail(DASHBOARD_NAME, storedBody) },
    },
    [`PUT ${cloudwatchApiUrls.dashboard(DASHBOARD_NAME)}`]: { body: { validationMessages: [] } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
  });
}

describe('DashboardPage', () => {
  it('should show text widgets and a placeholder for widgets Playground does not draw', async () => {
    mockDashboardApi();

    renderApp(DASHBOARD_PATH);

    expect(await screen.findByRole('heading', { level: 1, name: DASHBOARD_NAME })).toBeVisible();
    expect(screen.getByText('Orders team')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Error logs' })).toBeInTheDocument();
    expect(
      screen.getByText('Playground does not show log widgets. Saving the dashboard keeps it.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(document.title).toBe(`${DASHBOARD_NAME} | Dashboards | CloudWatch | us-east-1`);
  });

  it('should add a line widget below the others and save it with the stored widgets', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDashboardApi();
    renderApp(DASHBOARD_PATH);
    await user.click(await screen.findByRole('button', { name: 'Add widget' }));
    const dialog = screen.getByRole('dialog', { name: 'Add widget' });

    // Act
    await user.click(await within(dialog).findByRole('link', { name: CUSTOM_NAMESPACE }));
    await user.click(within(dialog).getByRole('link', { name: 'Api' }));
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Latency' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText(`Dashboard ${DASHBOARD_NAME} saved.`)).toBeInTheDocument();
    const [request] = getRequestBodies(
      fetchMock,
      'PUT',
      cloudwatchApiUrls.dashboard(DASHBOARD_NAME),
    );
    const saved = JSON.parse((request as { body: string }).body) as typeof storedBody;
    expect(saved.start).toBe('-PT6H');
    expect(saved.widgets).toHaveLength(3);
    expect(saved.widgets[1]).toEqual(logWidget);
    expect(saved.widgets[2]).toMatchObject({
      type: 'metric',
      x: 0,
      y: 6,
      width: 12,
      height: 6,
      properties: {
        title: 'Latency',
        metrics: [[CUSTOM_NAMESPACE, 'Latency', 'Api', 'orders', { stat: 'Average', period: 300 }]],
      },
    });
  });
});
