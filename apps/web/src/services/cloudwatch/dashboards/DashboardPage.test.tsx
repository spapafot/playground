import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createAlarm,
  createDashboardDetail,
  createSeries,
  CUSTOM_NAMESPACE,
} from '../cloudwatch-test-data';

const DASHBOARD_NAME = 'orders';
const DASHBOARD_PATH = `/cloudwatch/dashboards/${DASHBOARD_NAME}`;
const QUERIES_URL = '/api/cloudwatch/logs/queries';
const QUERY_ID = 'query-1';
const ALARM = createAlarm('orders-high', { state: 'ALARM' });

const textWidget = {
  type: 'text',
  x: 0,
  y: 0,
  width: 12,
  height: 2,
  properties: { markdown: '# Orders team\n- [Runbook](https://example.com/runbook)' },
};
const logWidget = {
  type: 'log',
  x: 12,
  y: 0,
  width: 12,
  height: 6,
  properties: { title: 'Error logs', query: "SOURCE '/aws/lambda/orders' | fields @message" },
};
const alarmWidget = {
  type: 'alarm',
  x: 0,
  y: 2,
  width: 12,
  height: 3,
  properties: { title: 'Order alarms', alarms: [ALARM.arn] },
};
const chartWidget = {
  type: 'chart',
  x: 0,
  y: 6,
  width: 24,
  height: 6,
  properties: { title: 'Fleet', aggregateBy: { key: 'x' } },
};
const storedBody = {
  start: '-PT6H',
  widgets: [textWidget, logWidget, alarmWidget, chartWidget],
};

interface SavedBody {
  start: string;
  widgets: Record<string, unknown>[];
}

function mockDashboardApi(body: unknown = storedBody) {
  return mockApi({
    [cloudwatchApiUrls.alarms]: { body: { alarms: [ALARM] } },
    [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    [cloudwatchApiUrls.dashboard(DASHBOARD_NAME)]: {
      body: { dashboard: createDashboardDetail(DASHBOARD_NAME, body) },
    },
    [`PUT ${cloudwatchApiUrls.dashboard(DASHBOARD_NAME)}`]: { body: { validationMessages: [] } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
    [`POST ${QUERIES_URL}`]: { body: { queryId: QUERY_ID } },
    [`${QUERIES_URL}/${QUERY_ID}`]: {
      body: {
        query: {
          id: QUERY_ID,
          status: 'Complete',
          fields: ['@message', '@ptr'],
          records: [{ '@message': 'order failed', '@ptr': 'p1' }],
          statistics: null,
        },
      },
    },
  });
}

async function saveAndReadBody(
  user: ReturnType<typeof userEvent.setup>,
  fetchMock: ReturnType<typeof mockApi>,
): Promise<SavedBody> {
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(`Dashboard ${DASHBOARD_NAME} saved.`)).toBeInTheDocument();
  const [request] = getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.dashboard(DASHBOARD_NAME));
  return JSON.parse((request as { body: string }).body) as SavedBody;
}

describe('DashboardPage', () => {
  it('should show text, logs table and alarm status widgets and a placeholder for others', async () => {
    // Arrange
    const fetchMock = mockDashboardApi();

    // Act
    renderApp(DASHBOARD_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: DASHBOARD_NAME })).toBeVisible();
    expect(screen.getByText('Orders team')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Runbook/ })).toHaveAttribute(
      'href',
      'https://example.com/runbook',
    );
    expect(await screen.findByText('order failed')).toBeInTheDocument();
    expect(screen.queryByText('@ptr')).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'orders-high' })).toBeInTheDocument();
    expect(screen.getByText('In alarm')).toBeInTheDocument();
    expect(
      screen.getByText('Playground does not show chart widgets. Saving the dashboard keeps it.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(getRequestBodies(fetchMock, 'POST', QUERIES_URL)).toEqual([
      expect.objectContaining({
        queryString: 'fields @message',
        logGroupNames: ['/aws/lambda/orders'],
      }),
    ]);
    expect(document.title).toBe(`${DASHBOARD_NAME} | Dashboards | CloudWatch | us-east-1`);
  });

  it('should add a line widget below the others and save it with the stored widgets', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDashboardApi();
    renderApp(DASHBOARD_PATH);
    await user.click(await screen.findByRole('button', { name: 'Add widget' }));
    const chooser = screen.getByRole('dialog', { name: 'Add widget' });
    await user.click(within(chooser).getByRole('button', { name: 'Next' }));
    const dialog = screen.getByRole('dialog', { name: 'Add line widget' });

    // Act
    await user.click(await within(dialog).findByRole('link', { name: CUSTOM_NAMESPACE }));
    await user.click(within(dialog).getByRole('link', { name: 'Api' }));
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Latency' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    const saved = await saveAndReadBody(user, fetchMock);

    // Assert
    expect(saved.start).toBe('-PT6H');
    expect(saved.widgets.slice(0, 4)).toEqual(storedBody.widgets);
    expect(saved.widgets[4]).toMatchObject({
      type: 'metric',
      x: 0,
      y: 12,
      width: 12,
      height: 6,
      properties: {
        title: 'Latency',
        view: 'timeSeries',
        metrics: [[CUSTOM_NAMESPACE, 'Latency', 'Api', 'orders', { stat: 'Average', period: 300 }]],
      },
    });
  });

  it('should add a text widget written in Markdown', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDashboardApi({ widgets: [] });
    renderApp(DASHBOARD_PATH);
    await user.click((await screen.findAllByRole('button', { name: 'Add widget' }))[0]!);
    const chooser = screen.getByRole('dialog', { name: 'Add widget' });
    await user.click(within(chooser).getByRole('radio', { name: /^Text/ }));
    await user.click(within(chooser).getByRole('button', { name: 'Next' }));
    const dialog = screen.getByRole('dialog', { name: 'Add text widget' });
    const markdown = within(dialog).getByRole('textbox', { name: 'Markdown' });

    // Act
    await user.clear(markdown);
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    expect(within(dialog).getByText('Enter some text.')).toBeInTheDocument();
    fireEvent.change(markdown, { target: { value: '## Deploys\n**Friday** freeze' } });
    await user.click(within(dialog).getByRole('button', { name: 'Create widget' }));
    expect(screen.getByText('Friday')).toBeInTheDocument();
    const saved = await saveAndReadBody(user, fetchMock);

    // Assert
    expect(saved.widgets).toEqual([
      {
        type: 'text',
        x: 0,
        y: 0,
        width: 12,
        height: 3,
        properties: { markdown: '## Deploys\n**Friday** freeze' },
      },
    ]);
  });

  it('should move and resize widgets with the arrow keys and push the widgets below', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDashboardApi();
    renderApp(DASHBOARD_PATH);
    const moveHandle = await screen.findByRole('button', { name: 'Move Order alarms' });

    // Act
    fireEvent.keyDown(moveHandle, { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Resize Order alarms' }), {
      key: 'ArrowDown',
    });
    const saved = await saveAndReadBody(user, fetchMock);

    // Assert: the alarm widget now ends at row 7, so the chart widget moves below it
    expect(saved.widgets[2]).toMatchObject({ x: 0, y: 3, width: 12, height: 4 });
    expect(saved.widgets[3]).toEqual({ ...chartWidget, y: 7 });
    expect(saved.widgets[0]).toEqual(textWidget);
  });

  it('should delete and duplicate widgets from their menus, and discard the changes', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDashboardApi();
    renderApp(DASHBOARD_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions for Fleet' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Actions for Error logs' }));
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate' }));

    // Assert
    expect(screen.queryByRole('listitem', { name: 'Fleet' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem', { name: 'Error logs' })).toHaveLength(2);
    expect(
      screen.getByText('The dashboard has unsaved changes. Choose Save to keep them.'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(screen.getByRole('listitem', { name: 'Fleet' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('should send expression rows and show a number widget with the latest value', async () => {
    // Arrange
    const numberWidget = {
      type: 'metric',
      x: 0,
      y: 0,
      width: 12,
      height: 3,
      properties: {
        title: 'Error rate',
        view: 'singleValue',
        metrics: [
          [CUSTOM_NAMESPACE, 'Errors', 'Api', 'orders', { id: 'errors', visible: false }],
          [{ expression: 'errors * 100', id: 'rate', label: 'Rate' }],
        ],
      },
    };
    const fetchMock = mockApi({
      [cloudwatchApiUrls.dashboard(DASHBOARD_NAME)]: {
        body: { dashboard: createDashboardDetail(DASHBOARD_NAME, { widgets: [numberWidget] }) },
      },
      [`POST ${cloudwatchApiUrls.metricData}`]: {
        body: { results: [createSeries('Rate', [3, 7.5])] },
      },
    });

    // Act
    renderApp(DASHBOARD_PATH);

    // Assert
    expect(await screen.findByText('7.5')).toBeInTheDocument();
    const [request] = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData);
    expect((request as { queries: unknown[] }).queries).toEqual([
      expect.objectContaining({ id: 'errors', metricName: 'Errors', returnData: false }),
      expect.objectContaining({ id: 'rate', expression: 'errors * 100', returnData: true }),
    ]);
  });

  it('should keep the edits after a change elsewhere, and save them on the second try', async () => {
    // Arrange
    const user = userEvent.setup();
    const url = cloudwatchApiUrls.dashboard(DASHBOARD_NAME);
    const changedBody = { widgets: [textWidget] };
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: [] } },
      ...changedElsewhere({
        read: `GET ${url}`,
        save: `PUT ${url}`,
        before: { dashboard: createDashboardDetail(DASHBOARD_NAME, { widgets: [chartWidget] }) },
        after: { dashboard: createDashboardDetail(DASHBOARD_NAME, changedBody) },
        saved: { status: 200, body: { validationMessages: [] } },
      }),
    });
    renderApp(DASHBOARD_PATH);
    await user.click(await screen.findByRole('button', { name: 'Actions for Fleet' }));
    await user.click(screen.getByRole('menuitem', { name: 'Duplicate' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('The dashboard changed since you opened this page');

    // Assert
    expect(screen.getAllByRole('listitem', { name: 'Fleet' })).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(`Dashboard ${DASHBOARD_NAME} saved.`)).toBeInTheDocument();
    const [first, second] = getRequestBodies(fetchMock, 'PUT', url) as {
      body: string;
      loaded: string;
    }[];
    expect(JSON.parse(first?.loaded ?? '')).toEqual({ widgets: [chartWidget] });
    expect(JSON.parse(second?.loaded ?? '')).toEqual(changedBody);
    expect(second?.body).toBe(first?.body);
  });

  it('should show a not-found state for a dashboard that does not exist', async () => {
    mockApi({
      [cloudwatchApiUrls.dashboard('missing')]: {
        status: 404,
        body: errorBody('NOT_FOUND', 'Dashboard missing does not exist'),
      },
    });

    renderApp('/cloudwatch/dashboards/missing');

    expect(await screen.findByText('Dashboard not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all dashboards' })).toBeInTheDocument();
  });
});
