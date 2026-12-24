import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  allMetrics,
  cloudwatchApiUrls,
  createAlarm,
  createSeries,
  TOPIC_ARN,
} from '../cloudwatch-test-data';

const ALARM_NAME = 'orders/latency high';
const EDIT_PATH = `/cloudwatch/alarms/${encodeURIComponent(ALARM_NAME)}/edit`;
const INCIDENT_PLAN_ARN = 'arn:aws:ssm-incidents::000000000000:response-plan/outage';

describe('EditAlarmPage', () => {
  it('should edit an anomaly detection alarm with its band', async () => {
    // Arrange
    const user = userEvent.setup();
    const alarm = createAlarm(ALARM_NAME, {
      threshold: null,
      comparisonOperator: 'LessThanLowerOrGreaterThanUpperThreshold',
      anomalyBandWidth: 2,
    });
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
      [`PUT ${cloudwatchApiUrls.alarm(ALARM_NAME)}`]: { body: { alarm } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [alarm] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
      [cloudwatchApiUrls.snsTopics]: { body: { topics: [] } },
    });
    renderApp(EDIT_PATH);

    // Act
    const bandWidth = await screen.findByRole('textbox', { name: 'Anomaly detection threshold' });
    expect(bandWidth).toHaveValue('2');
    expect(screen.getByRole('radio', { name: /Outside of the band/ })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /Lower than the band/ }));
    await user.clear(bandWidth);
    await user.type(bandWidth, '2.5');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.alarm(ALARM_NAME));
    expect(body).toMatchObject({
      comparisonOperator: 'LessThanLowerThreshold',
      anomalyBandWidth: 2.5,
    });
    expect(body).not.toHaveProperty('threshold');
  });

  it('should update a metric alarm with every setting but its name', async () => {
    // Arrange
    const user = userEvent.setup();
    const alarm = createAlarm(ALARM_NAME, {
      description: 'Orders are slow',
      alarmActions: [TOPIC_ARN, INCIDENT_PLAN_ARN],
    });
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
      [`PUT ${cloudwatchApiUrls.alarm(ALARM_NAME)}`]: { body: { alarm } },
      [`${cloudwatchApiUrls.alarm(ALARM_NAME)}/history`]: { body: { items: [] } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [alarm] } },
      [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
      [cloudwatchApiUrls.snsTopics]: { body: { topics: [{ name: 'alerts', arn: TOPIC_ARN }] } },
    });
    renderApp(EDIT_PATH);

    // Act
    const threshold = await screen.findByRole('textbox', { name: 'Threshold value' });
    await user.clear(threshold);
    await user.type(threshold, '20');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText(/1 more action that Playground can't edit/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('textbox', { name: 'Alarm name' })).toBeDisabled();
    await user.clear(screen.getByRole('textbox', { name: /Alarm description/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'PUT', cloudwatchApiUrls.alarm(ALARM_NAME));
    expect(body).toMatchObject({
      threshold: 20,
      alarmActions: [INCIDENT_PLAN_ARN, TOPIC_ARN],
      // What the page was filled from: the API changes only what differs from it
      loaded: { description: 'Orders are slow', threshold: alarm.threshold },
    });
    expect(body).not.toHaveProperty('name');
    expect(body).not.toHaveProperty('description');
    expect(body).not.toHaveProperty('tags');
  });

  it('should not open the wizard for an alarm on a Metrics Insights query', async () => {
    // Arrange
    const alarm = createAlarm(ALARM_NAME, {
      namespace: null,
      metricName: null,
      dimensions: [],
      statistic: null,
    });
    mockApi({
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [alarm] } },
    });

    // Act
    renderApp(EDIT_PATH);

    // Assert
    expect(await screen.findByText("Playground can't edit this alarm")).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });

  it('should say when the alarm to edit does not exist', async () => {
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'missing'),
      },
    });

    renderApp(EDIT_PATH);

    expect(await screen.findByText('Alarm not found')).toBeInTheDocument();
  });
});
