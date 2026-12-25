import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createAlarm,
  createSeries,
  CUSTOM_NAMESPACE,
} from '../../cloudwatch-test-data';

const ALARM_NAME = 'orders error rate';
const ALARM_PATH = `/cloudwatch/alarms/${encodeURIComponent(ALARM_NAME)}`;
const errorsMetric = {
  id: 'm1',
  namespace: CUSTOM_NAMESPACE,
  metricName: 'Latency',
  dimensions: [{ name: 'Api', value: 'orders' }],
  statistic: 'Average',
};
const requestsMetric = {
  id: 'm2',
  namespace: CUSTOM_NAMESPACE,
  metricName: 'Requests',
  dimensions: [],
  statistic: 'Sum',
};
const mathAlarm = createAlarm(ALARM_NAME, {
  math: {
    expression: 'm1 * 100 / m2',
    label: 'Error rate',
    metrics: [errorsMetric, requestsMetric],
  },
  wallClockWindow: { timezone: 'Europe/Athens' },
  warmUp: { minutes: 30, waitForFullPeriod: true },
  evaluationState: 'IN_WARM_UP',
  state: 'INSUFFICIENT_DATA',
});

function mockAlarmApi(alarm = mathAlarm) {
  return mockApi({
    [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
    [`PUT ${cloudwatchApiUrls.alarm(ALARM_NAME)}`]: { body: { alarm } },
    [`${cloudwatchApiUrls.alarm(ALARM_NAME)}/history`]: { body: { items: [] } },
    [cloudwatchApiUrls.alarms]: { body: { alarms: [alarm] } },
    [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Error rate')] } },
    [cloudwatchApiUrls.snsTopics]: { body: { topics: [] } },
  });
}

describe('metric math, evaluation window and warm-up', () => {
  it('should show the expression, its metrics, the window and the warm-up on the alarm page', async () => {
    // Arrange
    const fetchMock = mockAlarmApi();

    // Act
    renderApp(ALARM_PATH);

    // Assert
    expect(await screen.findByText('m1 * 100 / m2')).toBeVisible();
    expect(screen.getByText('m2: Playground/orders Requests (Sum)')).toBeVisible();
    expect(screen.getByText('Wall clock window (Europe/Athens)')).toBeVisible();
    expect(screen.getByText('30 minutes, the whole period')).toBeVisible();
    expect(screen.getByText('In warm-up: not evaluated yet')).toBeVisible();
    expect(screen.getAllByText('Error rate > 10 for 1 datapoints within 5 minutes')).toHaveLength(
      2,
    );
    // The graph is named after the expression it draws, not its first metric
    expect(screen.getByRole('heading', { level: 2, name: 'Error rate' })).toBeVisible();
    expect(screen.queryByRole('heading', { level: 2, name: 'Latency' })).toBeNull();
    expect(screen.getByText('Mute rules').closest('dt')?.nextElementSibling).toHaveTextContent(
      /^-$/,
    );
    const [graphRequest] = getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData);
    expect(graphRequest).toMatchObject({
      queries: [
        { id: 'm1', metricName: 'Latency', returnData: false },
        { id: 'm2', metricName: 'Requests', returnData: false },
        { id: 'e1', expression: 'm1 * 100 / m2', returnData: true },
      ],
    });
  });

  it('should edit the expression, the window and the warm-up of a math alarm', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAlarmApi();
    renderApp(`${ALARM_PATH}/edit`);

    // Act
    const expression = await screen.findByRole('textbox', { name: 'Expression' });
    expect(expression).toHaveValue('m1 * 100 / m2');
    expect(screen.getByRole('radio', { name: /Anomaly detection/ })).toBeDisabled();
    await user.clear(expression);
    await user.type(expression, 'm1 + m3');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(
      await screen.findByText('The expression uses m3, which is not a metric of this alarm.'),
    ).toBeVisible();
    await user.clear(expression);
    await user.type(expression, 'm1 + m2');
    await user.click(screen.getByRole('radio', { name: /Sliding window/ }));
    await user.clear(screen.getByRole('textbox', { name: 'Warm-up duration in minutes' }));
    await user.type(screen.getByRole('textbox', { name: 'Warm-up duration in minutes' }), '60');
    await user.click(screen.getByRole('checkbox', { name: /Wait for the whole warm-up period/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.alarm(ALARM_NAME));
    expect(body).toMatchObject({
      math: { expression: 'm1 + m2', label: 'Error rate', metrics: [errorsMetric, requestsMetric] },
      warmUp: { minutes: 60, waitForFullPeriod: false },
    });
    expect(body).not.toHaveProperty('wallClockWindow');
  });

  it('should change the label next to a stored statistic that the form does not know', async () => {
    // Arrange
    const user = userEvent.setup();
    const trimmedMetric = { ...requestsMetric, statistic: 'tm99' };
    const math = { ...mathAlarm.math, expression: 'm1 / m2', label: 'Error rate' };
    const alarm = createAlarm(ALARM_NAME, {
      math: { ...math, metrics: [errorsMetric, trimmedMetric] },
    });
    const fetchMock = mockAlarmApi(alarm);
    renderApp(`${ALARM_PATH}/edit`);

    // Act
    const label = await screen.findByRole('textbox', { name: /^Label/ });
    await user.clear(label);
    await user.type(label, 'Failures');
    for (let step = 1; step <= 3; step += 1) {
      await user.click(await screen.findByRole('button', { name: 'Next' }));
    }
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.alarm(ALARM_NAME))[0],
    ).toMatchObject({
      math: { label: 'Failures', metrics: [errorsMetric, trimmedMetric] },
    });
  });

  it('should keep an expression the emulator refuses on its step, with its message', async () => {
    // Arrange: the preview graph's request is refused, as the put would be
    const refusal = "Error in expression 'e1': Invalid syntax";
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm: mathAlarm } },
      [`${cloudwatchApiUrls.alarm(ALARM_NAME)}/history`]: { body: { items: [] } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [mathAlarm] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
      [`POST ${cloudwatchApiUrls.metricData}`]: {
        status: 400,
        body: errorBody('ValidationException', refusal),
      },
      [cloudwatchApiUrls.snsTopics]: { body: { topics: [] } },
    });
    renderApp(`${ALARM_PATH}/edit`);
    const expression = await screen.findByRole('textbox', { name: 'Expression' });
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData)).not.toHaveLength(0),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    await waitFor(() => expect(expression).toHaveAccessibleDescription(new RegExp(refusal)));
    expect(screen.getByRole('textbox', { name: 'Expression' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Update alarm' })).not.toBeInTheDocument();
  });

  it('should add math, a metric and a wall clock window to an alarm on one metric', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAlarmApi(createAlarm(ALARM_NAME));
    renderApp(`${ALARM_PATH}/edit`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Add math' }));
    await user.click(screen.getByRole('button', { name: 'Add metric' }));
    const modal = await screen.findByRole('dialog', { name: 'Select metric' });
    await user.click(await within(modal).findByRole('link', { name: CUSTOM_NAMESPACE }));
    await user.click(within(modal).getByRole('link', { name: 'Api' }));
    await user.click(await within(modal).findByRole('radio', { name: 'Errors' }));
    await user.click(within(modal).getByRole('button', { name: 'Select metric' }));
    const expression = screen.getByRole('textbox', { name: 'Expression' });
    await user.clear(expression);
    await user.type(expression, 'm1 / m2');
    await user.click(screen.getByRole('radio', { name: /Wall clock window/ }));
    await user.type(screen.getByRole('combobox', { name: /Time zone/ }), '+05:30');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Wall clock window (+05:30)')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.alarm(ALARM_NAME));
    expect(body).toMatchObject({
      math: {
        expression: 'm1 / m2',
        metrics: [
          errorsMetric,
          { id: 'm2', metricName: 'Errors', dimensions: errorsMetric.dimensions },
        ],
      },
      wallClockWindow: { timezone: '+05:30' },
    });
  });
});
