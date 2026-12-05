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
});
