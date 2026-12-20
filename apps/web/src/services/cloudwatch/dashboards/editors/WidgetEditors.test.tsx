import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createAlarm,
  createDashboardDetail,
  createSeries,
  CUSTOM_NAMESPACE,
} from '../../cloudwatch-test-data';
import { createLogGroupSummary, logsApiUrls } from '../../logs/logs-test-data';

const NAME = 'orders';
const PATH = `/cloudwatch/dashboards/${NAME}`;
const ALARM = createAlarm('orders-high');
const latencyWidget = {
  type: 'metric',
  x: 0,
  y: 0,
  width: 12,
  height: 6,
  properties: {
    title: 'Latency',
    view: 'timeSeries',
    legend: { position: 'right' },
    metrics: [[CUSTOM_NAMESPACE, 'Latency', 'Api', 'orders']],
  },
};

type User = ReturnType<typeof userEvent.setup>;

function mockDashboard(widgets: unknown[]) {
  return mockApi({
    [cloudwatchApiUrls.alarms]: { body: { alarms: [ALARM] } },
    [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    [logsApiUrls.logGroups]: { body: { logGroups: [createLogGroupSummary('/app/orders')] } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
    [cloudwatchApiUrls.dashboard(NAME)]: {
      body: { dashboard: createDashboardDetail(NAME, { widgets }) },
    },
    [`PUT ${cloudwatchApiUrls.dashboard(NAME)}`]: { body: { validationMessages: [] } },
  });
}

async function savedWidgets(user: User, fetchMock: ReturnType<typeof mockApi>) {
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await screen.findByText(`Dashboard ${NAME} saved.`);
  const [request] = getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.dashboard(NAME));
  return (JSON.parse((request as { body: string }).body) as { widgets: Record<string, unknown>[] })
    .widgets;
}

async function openNewWidgetEditor(user: User, typeLabel: RegExp, editorName: string) {
  await user.click((await screen.findAllByRole('button', { name: 'Add widget' }))[0]!);
  const chooser = screen.getByRole('dialog', { name: 'Add widget' });
  await user.click(within(chooser).getByRole('radio', { name: typeLabel }));
  await user.click(within(chooser).getByRole('button', { name: 'Next' }));
  return screen.getByRole('dialog', { name: editorName });
}

describe('widget editors', () => {
  it('should add an expression to a metric widget, check its id and keep other properties', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDashboard([latencyWidget]);
    renderApp(PATH);
    await user.click(await screen.findByRole('button', { name: 'Actions for Latency' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit widget' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add expression' }));
    const idField = within(dialog).getByRole('textbox', { name: 'Id of expression 1' });
    await user.clear(idField);
    await user.type(idField, 'm1');
    await user.click(within(dialog).getByRole('button', { name: 'Update widget' }));
    expect(within(dialog).getByText('Another row uses this id.')).toBeVisible();
    expect(within(dialog).getByText('Enter an expression.')).toBeVisible();
    await user.clear(idField);
    await user.type(idField, 'doubled');
    await user.type(within(dialog).getByRole('textbox', { name: 'Expression 1' }), 'm1 * 2');
    await user.click(within(dialog).getByRole('checkbox', { name: /Graph only the expressions/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Update widget' }));
    const [widget] = await savedWidgets(user, fetchMock);

    // Assert
    expect(widget).toMatchObject({
      x: 0,
      y: 0,
      properties: {
        title: 'Latency',
        legend: { position: 'right' },
        metrics: [
          [{ expression: 'm1 * 2', id: 'doubled' }],
          [
            CUSTOM_NAMESPACE,
            'Latency',
            'Api',
            'orders',
            { stat: 'Average', period: 300, id: 'm1', visible: false },
          ],
        ],
      },
    });
  });

  it('should add an alarm status widget for the chosen alarms', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDashboard([]);
    renderApp(PATH);
    const dialog = await openNewWidgetEditor(user, /^Alarm status/, 'Add alarm status widget');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    expect(within(dialog).getByText('Choose at least one alarm.')).toBeVisible();
    await user.click(await within(dialog).findByRole('checkbox', { name: 'orders-high' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    const widgets = await savedWidgets(user, fetchMock);

    // Assert
    expect(widgets).toEqual([
      {
        type: 'alarm',
        x: 0,
        y: 0,
        width: 12,
        height: 3,
        properties: { title: 'Alarm status', alarms: [ALARM.arn] },
      },
    ]);
  });

  it('should add a logs table widget that names its log groups in SOURCE commands', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDashboard([]);
    renderApp(PATH);
    const dialog = await openNewWidgetEditor(user, /^Logs table/, 'Add logs table widget');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    expect(within(dialog).getByText('Choose at least one log group.')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: /Log groups/ }));
    await user.click(await screen.findByRole('option', { name: '/app/orders' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Widget title' }), 'Errors');
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    const widgets = await savedWidgets(user, fetchMock);

    // Assert
    expect(widgets).toEqual([
      {
        type: 'log',
        x: 0,
        y: 0,
        width: 24,
        height: 6,
        properties: {
          title: 'Errors',
          query:
            "SOURCE '/app/orders' | fields @timestamp, @message, @logStream, @log\n| sort @timestamp desc\n| limit 20",
          region: 'us-east-1',
          view: 'table',
        },
      },
    ]);
  });

  it('should ask for a gauge range before adding a gauge widget', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDashboard([]);
    renderApp(PATH);
    const dialog = await openNewWidgetEditor(user, /^Gauge/, 'Add gauge widget');

    // Act
    const maximum = within(dialog).getByRole('textbox', { name: 'Gauge maximum' });
    await user.clear(maximum);
    await user.type(maximum, '-5');
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));

    // Assert
    expect(within(dialog).getByText('The maximum must be greater than the minimum.')).toBeVisible();
    expect(
      within(dialog).getByText('Choose at least one metric or add an expression.'),
    ).toBeVisible();
  });
});
