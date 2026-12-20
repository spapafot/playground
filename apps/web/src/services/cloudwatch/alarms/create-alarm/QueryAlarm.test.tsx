import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cloudwatchApiUrls, createAlarm, createSeries } from '../../cloudwatch-test-data';

const ALARM_NAME = 'orders requests';
const ALARM_PATH = `/cloudwatch/alarms/${encodeURIComponent(ALARM_NAME)}`;
const QUERY_ALARMS_URL = '/api/cloudwatch/query-alarms';
const NAMESPACE = 'lc-shop';
const GROUPED_SQL = `SELECT SUM(Requests) FROM "${NAMESPACE}" GROUP BY Api`;
const metrics = [
  { namespace: NAMESPACE, metricName: 'Requests', dimensions: [{ name: 'Api', value: 'orders' }] },
];
const queryAlarm = createAlarm(ALARM_NAME, {
  namespace: null,
  metricName: null,
  dimensions: [],
  statistic: null,
  period: 60,
  threshold: 10,
  state: 'ALARM',
  insightsQuery: { query: GROUPED_SQL, label: null },
});

function mockAlarmApi(alarm = queryAlarm) {
  return mockApi({
    [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
    [`PUT ${QUERY_ALARMS_URL}/${encodeURIComponent(ALARM_NAME)}`]: { body: { alarm } },
    [`POST ${QUERY_ALARMS_URL}`]: { status: 201, body: { alarm } },
    [`${cloudwatchApiUrls.alarm(ALARM_NAME)}/history`]: { body: { items: [] } },
    [`${cloudwatchApiUrls.alarm(ALARM_NAME)}/contributors`]: {
      body: {
        contributors: [
          {
            id: '0e32639280c9ed9f',
            attributes: { Api: 'orders' },
            stateReason: 'Threshold Crossed: 1 out of the last 1 datapoints [50.0] was greater',
            stateTransitionedTimestamp: '2026-12-20T08:09:10.073Z',
          },
        ],
      },
    },
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [cloudwatchApiUrls.metrics]: { body: { metrics } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('orders')] } },
    [cloudwatchApiUrls.snsTopics]: { body: { topics: [] } },
  });
}

async function chooseOption(
  user: ReturnType<typeof userEvent.setup>,
  label: RegExp,
  option: string,
) {
  await user.click(screen.getByRole('button', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

describe('alarms on a Metrics Insights query', () => {
  it('should show the query, graph it and list the groups in alarm', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAlarmApi();

    // Act
    renderApp(ALARM_PATH);
    await user.click(await screen.findByRole('tab', { name: 'Contributors' }));

    // Assert
    expect(screen.getByText(GROUPED_SQL)).toBeVisible();
    expect(
      screen.getByText('One per group: the alarm is in alarm while any group is'),
    ).toBeVisible();
    expect(await screen.findByText('Api = orders')).toBeVisible();
    expect(screen.getAllByText('Query > 10 for 1 datapoints within 1 minute')).toHaveLength(2);
    const [graphRequest] = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData);
    expect(graphRequest).toMatchObject({
      queries: [{ id: 'q1', expression: GROUPED_SQL, period: 60 }],
    });
  });

  it('should edit the query of an alarm in the SQL editor', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAlarmApi();
    renderApp(`${ALARM_PATH}/edit`);

    // Act
    const editor = await screen.findByRole('textbox', { name: 'SQL query' });
    expect(editor).toHaveValue(GROUPED_SQL);
    expect(screen.getByRole('radio', { name: /Anomaly detection/ })).toBeDisabled();
    fireEvent.change(editor, { target: { value: 'm1 * 2' } });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(
      await screen.findByText('Enter a Metrics Insights query that starts with SELECT.'),
    ).toBeVisible();
    fireEvent.change(editor, { target: { value: `SELECT MAX(Requests) FROM "${NAMESPACE}"` } });
    await user.type(screen.getByRole('textbox', { name: 'Query label' }), 'Peak');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    const [body] = getRequestBodies(
      fetchMock,
      'PUT',
      `${QUERY_ALARMS_URL}/${encodeURIComponent(ALARM_NAME)}`,
    );
    expect(body).toMatchObject({
      query: `SELECT MAX(Requests) FROM "${NAMESPACE}"`,
      label: 'Peak',
      period: 60,
      threshold: 10,
      comparisonOperator: 'GreaterThanThreshold',
    });
    expect(body).not.toHaveProperty('namespace');
  });

  it('should create an alarm on a query from the builder', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAlarmApi();
    renderApp('/cloudwatch/alarms/create');

    // Act
    await user.click(await screen.findByRole('radio', { name: /Metrics Insights query/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Choose a namespace.')).toBeVisible();
    await chooseOption(user, /^Namespace/, NAMESPACE);
    await chooseOption(user, /^Metric name/, 'Requests');
    await user.type(screen.getByRole('textbox', { name: 'Threshold value' }), '5');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.type(await screen.findByRole('textbox', { name: 'Alarm name' }), ALARM_NAME);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(`SELECT AVG(Requests) FROM "${NAMESPACE}"`)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Create alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully created alarm ${ALARM_NAME}.`)).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'POST', QUERY_ALARMS_URL);
    expect(body).toMatchObject({
      name: ALARM_NAME,
      query: `SELECT AVG(Requests) FROM "${NAMESPACE}"`,
      period: 300,
      threshold: 5,
    });
  });
});
