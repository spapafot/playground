import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  cloudwatchApiUrls,
  createAlarm,
  createSeries,
  CUSTOM_NAMESPACE,
  TOPIC_ARN,
} from '../cloudwatch-test-data';
import { createCompositeAlarm } from './composite/composite-test-data';
import { createLogAlarm, LOG_ALARM_ROLE_ARN } from './log-alarms/log-alarm-test-data';

const ALARM_NAME = 'orders/latency high';
const DETAIL_PATH = `/cloudwatch/alarms/${encodeURIComponent(ALARM_NAME)}`;
const alarm = createAlarm(ALARM_NAME, {
  state: 'ALARM',
  description: 'Orders are slow',
  alarmActions: [TOPIC_ARN],
  treatMissingData: 'breaching',
});

function mockDetailApi() {
  return mockApi({
    [`PUT ${cloudwatchApiUrls.alarm(ALARM_NAME)}/actions-enabled`]: { status: 204 },
    [cloudwatchApiUrls.alarms]: { body: { alarms: [alarm] } },
    [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
    [`${cloudwatchApiUrls.alarm(ALARM_NAME)}/history`]: {
      body: {
        items: [
          {
            timestamp: '2026-11-15T08:29:02.475Z',
            type: 'StateUpdate',
            summary: 'Alarm updated from INSUFFICIENT_DATA to ALARM',
            data: '{}',
          },
        ],
      },
    },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
  });
}

describe('AlarmDetailPage', () => {
  it('should show the alarm details and graph its metric with the threshold', async () => {
    // Arrange
    const fetchMock = mockDetailApi();

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: ALARM_NAME })).toBeVisible();
    expect(screen.getByText('Orders are slow')).toBeInTheDocument();
    expect(screen.getAllByText('Latency > 10 for 1 datapoints within 5 minutes').length).toBe(2);
    expect(screen.getByText('Treat missing data as bad (breaching threshold)')).toBeVisible();
    expect(screen.getByText(CUSTOM_NAMESPACE)).toBeInTheDocument();
    expect(screen.getByText('Api = orders')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', cloudwatchApiUrls.metricData)).toMatchObject([
      { queries: [{ namespace: CUSTOM_NAMESPACE, stat: 'Average', period: 300 }] },
    ]);
    expect(document.title).toBe(`${ALARM_NAME} | Alarms | CloudWatch | us-east-1`);
  });

  it('should list the actions and the history in their tabs', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailApi();
    renderApp(DETAIL_PATH);
    const actionsTable = await screen.findByRole('table', { name: 'Alarm actions' });
    expect(within(actionsTable).getByText(TOPIC_ARN)).toBeInTheDocument();
    expect(within(actionsTable).getByText('Notification')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('tab', { name: 'History' }));

    // Assert
    expect(
      await screen.findByText('Alarm updated from INSUFFICIENT_DATA to ALARM'),
    ).toBeInTheDocument();
    expect(screen.getByText('State update')).toBeInTheDocument();
  });

  it('should disable the alarm actions from the Actions menu', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockDetailApi();
    const actionsPath = `${cloudwatchApiUrls.alarm(ALARM_NAME)}/actions-enabled`;
    renderApp(DETAIL_PATH);
    await screen.findByRole('heading', { level: 1, name: ALARM_NAME });

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Disable actions' }));

    // Assert
    expect(await screen.findByText(`Actions disabled for ${ALARM_NAME}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', actionsPath)).toEqual([{ enabled: false }]);
  });

  it('should say when the alarm does not exist', async () => {
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'missing'),
      },
    });

    renderApp(DETAIL_PATH);

    expect(await screen.findByText('Alarm not found')).toBeInTheDocument();
  });

  it('should name each action type and what it does', async () => {
    // Arrange
    const withActions = createAlarm(ALARM_NAME, {
      alarmActions: ['arn:aws:lambda:us-east-1:000000000000:function:on-alarm'],
      okActions: ['arn:aws:ssm:us-east-1:000000000000:opsitem:1'],
      insufficientDataActions: [
        'arn:aws:autoscaling:us-east-1:000000000000:scalingPolicy:1a:autoScalingGroupName/web:policyName/scale-out',
      ],
    });
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [withActions] } },
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm: withActions } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
    });

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    const actionsTable = await screen.findByRole('table', { name: 'Alarm actions' });
    expect(within(actionsTable).getByText('Lambda action')).toBeInTheDocument();
    expect(within(actionsTable).getByText('on-alarm')).toBeInTheDocument();
    expect(within(actionsTable).getByText('Create an OpsItem with severity 1')).toBeInTheDocument();
    expect(within(actionsTable).getByText('Auto Scaling action')).toBeInTheDocument();
    expect(within(actionsTable).getByText('scale-out')).toBeInTheDocument();
  });

  it('should save the tags from Manage tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const tagsPath = `${cloudwatchApiUrls.alarm(ALARM_NAME)}/tags`;
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [alarm] } },
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
      [tagsPath]: { body: { tags: { team: 'orders' } } },
      [`PUT ${tagsPath}`]: { status: 204 },
    });
    renderApp(DETAIL_PATH);
    await user.click(await screen.findByRole('tab', { name: 'Tags' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = screen.getByRole('dialog', { name: 'Manage tags' });
    await user.click(within(dialog).getByRole('button', { name: 'Add new tag' }));
    const keys = within(dialog).getAllByRole('textbox', { name: /Key/ });
    await user.type(keys[1] as HTMLElement, 'tier');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Tags for alarm ${ALARM_NAME} updated successfully.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', tagsPath)).toEqual([
      { tags: { team: 'orders', tier: '' }, loaded: { team: 'orders' } },
    ]);
  });

  it('should show a composite alarm with its rule, suppressor and the alarms in the rule', async () => {
    // Arrange
    const composite = createCompositeAlarm('checkout-health', {
      alarmRule: 'ALARM("orders-latency") AND NOT ALARM("deploying")',
      actionsSuppressor: 'deploying',
      actionsSuppressorWaitPeriod: 120,
      actionsSuppressorExtensionPeriod: 60,
      actionsSuppressedBy: 'WaitPeriod',
    });
    const child = createAlarm('orders-latency', { state: 'ALARM' });
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [composite, child] } },
      [cloudwatchApiUrls.alarm('checkout-health')]: { body: { alarm: composite } },
      [`${cloudwatchApiUrls.alarm('checkout-health')}/children`]: {
        body: { alarms: [child] },
      },
    });

    // Act
    renderApp('/cloudwatch/alarms/checkout-health');

    // Assert
    expect(
      await screen.findByText('ALARM("orders-latency") AND NOT ALARM("deploying")'),
    ).toBeVisible();
    expect(screen.getByText('Composite alarm')).toBeInTheDocument();
    expect(screen.getByText('Suppressed during the wait period')).toBeInTheDocument();
    expect(screen.getByText('120 seconds')).toBeInTheDocument();
    const children = await screen.findByRole('table', { name: 'Alarms in the rule' });
    expect(within(children).getByRole('link', { name: 'orders-latency' })).toHaveAttribute(
      'href',
      '/cloudwatch/alarms/orders-latency',
    );
    expect(within(children).getByText('In alarm')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Alarm graph' })).not.toBeInTheDocument();
  });

  it('should show an anomaly detection alarm with its band instead of metric math', async () => {
    // Arrange
    const anomaly = createAlarm(ALARM_NAME, {
      threshold: null,
      comparisonOperator: 'GreaterThanUpperThreshold',
      anomalyBandWidth: 2,
    });
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [anomaly] } },
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm: anomaly } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
    });

    // Act
    renderApp(DETAIL_PATH);

    // Assert
    expect(await screen.findByText('Anomaly detection')).toBeInTheDocument();
    expect(
      screen.getAllByText(
        'Latency greater than the band (width: 2) for 1 datapoints within 5 minutes',
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/metric math expression/)).not.toBeInTheDocument();
  });

  it('should list the composite alarms that use the alarm in Parent alarms', async () => {
    // Arrange
    const user = userEvent.setup();
    const parent = createCompositeAlarm('checkout-health', {
      state: 'ALARM',
      stateUpdatedTimestamp: '2026-11-15T08:30:00.000Z',
    });
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [alarm, parent] } },
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
      [`${cloudwatchApiUrls.alarm(ALARM_NAME)}/parents`]: { body: { alarms: [parent] } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
    });
    renderApp(DETAIL_PATH);

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Parent alarms' }));

    // Assert
    const parents = await screen.findByRole('table', { name: 'Parent alarms' });
    expect(within(parents).getByRole('link', { name: 'checkout-health' })).toHaveAttribute(
      'href',
      '/cloudwatch/alarms/checkout-health',
    );
    expect(within(parents).getByText('In alarm')).toBeInTheDocument();
    expect(within(parents).getByText('2026-11-15 08:30:00')).toBeInTheDocument();
  });

  it('should say when no composite alarm uses the alarm', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [alarm] } },
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
      [`${cloudwatchApiUrls.alarm(ALARM_NAME)}/parents`]: { body: { alarms: [] } },
      [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
    });
    renderApp(DETAIL_PATH);

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Parent alarms' }));

    // Assert
    expect(
      await screen.findByText('No composite alarm uses this alarm in its rule.'),
    ).toBeVisible();
  });

  it('should show a log alarm with its query, schedule and history', async () => {
    // Arrange
    const user = userEvent.setup();
    const logAlarm = createLogAlarm('orders-errors', { state: 'ALARM' });
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [logAlarm] } },
      [cloudwatchApiUrls.alarm('orders-errors')]: { body: { alarm: logAlarm } },
      [`${cloudwatchApiUrls.alarm('orders-errors')}/history`]: {
        body: {
          items: [
            {
              timestamp: '2026-11-15T08:29:02.475Z',
              type: 'StateUpdate',
              summary: 'Alarm updated from INSUFFICIENT_DATA to ALARM',
              data: '{}',
            },
          ],
        },
      },
    });

    renderApp('/cloudwatch/alarms/orders-errors');
    expect(
      await screen.findByText('fields @timestamp, @message | filter @message like /ERROR/'),
    ).toBeVisible();

    // Act
    await user.click(screen.getByRole('tab', { name: 'History' }));

    // Assert
    expect(screen.getByText('Log alarm')).toBeInTheDocument();
    expect(screen.getByText('Every 5 minutes')).toBeInTheDocument();
    expect(screen.getByText('Last 5 minutes before each run')).toBeInTheDocument();
    expect(screen.getByText('1 out of 2')).toBeInTheDocument();
    expect(screen.getByText(LOG_ALARM_ROLE_ARN)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '/orders/api' })).toHaveAttribute(
      'href',
      '/cloudwatch/log-groups/%2Forders%2Fapi',
    );
    expect(screen.queryByRole('region', { name: 'Alarm graph' })).not.toBeInTheDocument();
    expect(await screen.findByText('Alarm updated from INSUFFICIENT_DATA to ALARM')).toBeVisible();
  });

  it('should open the edit page from Edit', async () => {
    // Arrange
    const user = userEvent.setup();
    mockDetailApi();
    renderApp(DETAIL_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit' }));

    // Assert
    expect(await screen.findByRole('textbox', { name: 'Threshold value' })).toHaveValue('10');
  });
});
