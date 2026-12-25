import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { allMetrics, cloudwatchApiUrls, createAlarm, createSeries } from '../cloudwatch-test-data';
import type { AlarmSummary } from './alarms-types';
import { createCompositeAlarm } from './composite/composite-test-data';
import { createLogAlarm, createLogAlarmQuery } from './log-alarms/log-alarm-test-data';

const ALARM_NAME = 'orders-latency';
const EDIT_PATH = `/cloudwatch/alarms/${ALARM_NAME}/edit`;
const CHANGED_TITLE = 'The alarm changed since you opened this page';
const OPENED_SQL = 'SELECT MAX(Requests) FROM "lc-shop"';
const TYPED_SQL = 'SELECT MIN(Requests) FROM "lc-shop"';

interface AlarmKind {
  kind: string;
  alarm: AlarmSummary;
  saveUrl: string;
}

const metricAlarm = createAlarm(ALARM_NAME, { description: 'opened', threshold: 10 });
const queryAlarm = createAlarm(ALARM_NAME, {
  description: 'opened',
  namespace: null,
  metricName: null,
  dimensions: [],
  statistic: null,
  threshold: 10,
  insightsQuery: { query: OPENED_SQL, label: null },
});
const logAlarm = createLogAlarm(ALARM_NAME, { description: 'opened', threshold: 10 });

const WIZARD_ALARMS: AlarmKind[] = [
  { kind: 'a metric', alarm: metricAlarm, saveUrl: cloudwatchApiUrls.alarm(ALARM_NAME) },
  {
    kind: 'a query',
    alarm: queryAlarm,
    saveUrl: `/api/cloudwatch/query-alarms/${ALARM_NAME}`,
  },
  { kind: 'logs', alarm: logAlarm, saveUrl: `/api/cloudwatch/log-alarms/${ALARM_NAME}` },
];

function mockAlarmApi(routes: Parameters<typeof mockApi>[0]) {
  return mockApi({
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [cloudwatchApiUrls.metrics]: { body: { metrics: allMetrics } },
    [`POST ${cloudwatchApiUrls.metricData}`]: { body: { results: [createSeries('Latency')] } },
    [cloudwatchApiUrls.snsTopics]: { body: { topics: [] } },
    [`${cloudwatchApiUrls.alarm(ALARM_NAME)}/history`]: { body: { items: [] } },
    [`${cloudwatchApiUrls.alarm(ALARM_NAME)}/children`]: { body: { alarms: [] } },
    '/api/cloudwatch/log-groups': { body: { logGroups: [] } },
    '/api/cloudwatch/service-roles': { body: { roles: [] } },
    ...routes,
  });
}

function alarmChangedElsewhere(
  alarm: AlarmSummary,
  saveUrl: string,
  changes: Partial<AlarmSummary> = { description: 'elsewhere' },
) {
  const changed = { ...alarm, ...changes };
  return changedElsewhere({
    read: `GET ${cloudwatchApiUrls.alarm(ALARM_NAME)}`,
    save: `PUT ${saveUrl}`,
    before: { alarm },
    after: { alarm: changed },
    saved: { status: 200, body: { alarm: changed } },
  });
}

async function goToReview(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  for (let step = 1; step <= 3; step += 1) {
    await user.click(await screen.findByRole('button', { name: 'Next' }));
  }
}

describe('saving an alarm that changed elsewhere', () => {
  it.each(WIZARD_ALARMS)(
    'should keep the typed values of an alarm on $kind and save them again',
    async ({ alarm, saveUrl }) => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockAlarmApi(alarmChangedElsewhere(alarm, saveUrl));
      renderApp(EDIT_PATH);
      const threshold = await screen.findByRole('textbox', { name: 'Threshold value' });
      await user.clear(threshold);
      await user.type(threshold, '25');
      await goToReview(user);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Update alarm' }));
      expect(await screen.findByText(CHANGED_TITLE)).toBeVisible();
      expect(screen.getByText('elsewhere')).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Update alarm' }));

      // Assert
      expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
      const bodies = getRequestBodies(fetchMock, 'PUT', saveUrl);
      expect(bodies).toEqual([
        expect.objectContaining({
          threshold: 25,
          description: 'opened',
          loaded: expect.objectContaining({ threshold: 10, description: 'opened' }) as unknown,
        }),
        expect.objectContaining({
          threshold: 25,
          description: 'elsewhere',
          loaded: expect.objectContaining({ threshold: 10, description: 'elsewhere' }) as unknown,
        }),
      ]);
    },
  );

  it('should keep the typed values of a composite alarm and save them again', async () => {
    // Arrange
    const user = userEvent.setup();
    const saveUrl = `/api/cloudwatch/composite-alarms/${ALARM_NAME}`;
    const alarm = createCompositeAlarm(ALARM_NAME, {
      description: 'opened',
      alarmRule: 'ALARM("a") OR ALARM("b")',
      actionsSuppressor: 'deploying',
      actionsSuppressorWaitPeriod: 300,
    });
    const fetchMock = mockAlarmApi(alarmChangedElsewhere(alarm, saveUrl));
    renderApp(EDIT_PATH);
    const wait = await screen.findByRole('spinbutton', { name: 'Wait period' });
    await user.clear(wait);
    await user.type(wait, '600');

    // Act
    await user.click(screen.getByRole('button', { name: 'Update composite alarm' }));
    expect(await screen.findByText(CHANGED_TITLE)).toBeVisible();
    expect(wait).toHaveValue(600);
    expect(screen.getByRole('textbox', { name: /Alarm description/ })).toHaveValue('elsewhere');
    await user.click(screen.getByRole('button', { name: 'Update composite alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)[1]).toMatchObject({
      actionsSuppressorWaitPeriod: 600,
      description: 'elsewhere',
      loaded: { actionsSuppressorWaitPeriod: 300, description: 'elsewhere' },
    });
  });

  it('should not put back the math and the warm-up when only the threshold changed', async () => {
    // Arrange: somebody else switches the warm-up on and changes the threshold too
    const user = userEvent.setup();
    const saveUrl = cloudwatchApiUrls.alarm(ALARM_NAME);
    const fetchMock = mockAlarmApi(
      alarmChangedElsewhere(metricAlarm, saveUrl, {
        warmUp: { minutes: 30, waitForFullPeriod: false },
        comparisonOperator: 'LessThanThreshold',
      }),
    );
    renderApp(EDIT_PATH);
    await user.click(await screen.findByRole('radio', { name: /Wall clock window/ }));
    const threshold = screen.getByRole('textbox', { name: 'Threshold value' });
    await user.clear(threshold);
    await user.type(threshold, '25');
    await goToReview(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));
    await screen.findByText(CHANGED_TITLE);
    await user.click(screen.getByRole('button', { name: 'Update alarm' }));

    // Assert: the threshold takes its condition along, the evaluation window does not take the
    // warm-up along
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)[1]).toMatchObject({
      threshold: 25,
      comparisonOperator: 'GreaterThanThreshold',
      wallClockWindow: {},
      warmUp: { minutes: 30, waitForFullPeriod: false },
      loaded: {
        comparisonOperator: 'LessThanThreshold',
        warmUp: { minutes: 30, waitForFullPeriod: false },
      },
    });
  });

  it('should save the threshold with the metric that the review shows', async () => {
    // Arrange: the threshold is made for the opened metric, somebody else picks another one
    const user = userEvent.setup();
    const saveUrl = cloudwatchApiUrls.alarm(ALARM_NAME);
    const fetchMock = mockAlarmApi(
      alarmChangedElsewhere(metricAlarm, saveUrl, {
        metricName: 'Requests',
        statistic: 'Sum',
        treatMissingData: 'breaching',
      }),
    );
    renderApp(EDIT_PATH);
    const threshold = await screen.findByRole('textbox', { name: 'Threshold value' });
    await user.clear(threshold);
    await user.type(threshold, '25');
    await goToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));

    // Act
    expect(await screen.findByText('Statistic: Sum')).toBeVisible();
    expect(screen.getByText(/^Metric: .* Requests/)).toBeVisible();
    expect(screen.queryByText(/^Missing data treatment: /)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)[1]).toMatchObject({
      metricName: metricAlarm.metricName,
      statistic: metricAlarm.statistic,
      threshold: 25,
      treatMissingData: 'breaching',
      loaded: { metricName: 'Requests', statistic: 'Sum', treatMissingData: 'breaching' },
    });
  });

  it('should name the stored suppressor and save the one that the form shows', async () => {
    // Arrange: the user changes the wait period, somebody else removes the suppressor
    const user = userEvent.setup();
    const saveUrl = `/api/cloudwatch/composite-alarms/${ALARM_NAME}`;
    const alarm = createCompositeAlarm(ALARM_NAME, {
      actionsSuppressor: 'deploying',
      actionsSuppressorWaitPeriod: 300,
      actionsSuppressorExtensionPeriod: 60,
    });
    const fetchMock = mockAlarmApi(
      alarmChangedElsewhere(alarm, saveUrl, {
        actionsSuppressor: null,
        actionsSuppressorWaitPeriod: null,
        actionsSuppressorExtensionPeriod: null,
      }),
    );
    renderApp(EDIT_PATH);
    const wait = await screen.findByRole('spinbutton', { name: 'Wait period' });
    await user.clear(wait);
    await user.type(wait, '600');
    await user.click(screen.getByRole('button', { name: 'Update composite alarm' }));

    // Act
    expect(await screen.findByText('Suppressor alarm: none')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Update composite alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)[1]).toMatchObject({
      actionsSuppressor: 'deploying',
      actionsSuppressorWaitPeriod: 600,
      actionsSuppressorExtensionPeriod: 60,
    });
  });

  it('should send the opened query when the statement was edited', async () => {
    // Arrange
    const user = userEvent.setup();
    const saveUrl = `/api/cloudwatch/query-alarms/${ALARM_NAME}`;
    const fetchMock = mockAlarmApi({
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm: queryAlarm } },
      [`PUT ${saveUrl}`]: { body: { alarm: queryAlarm } },
    });
    renderApp(EDIT_PATH);
    const editor = await screen.findByRole('textbox', { name: 'SQL query' });

    // Act
    fireEvent.change(editor, { target: { value: TYPED_SQL } });
    await goToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)).toEqual([
      expect.objectContaining({
        query: TYPED_SQL,
        loaded: expect.objectContaining({ query: OPENED_SQL }) as unknown,
      }),
    ]);
  });
});

describe('saving an alarm with stored values that the form would refuse', () => {
  it.each([
    {
      stored: 'a trimmed mean',
      alarm: { ...metricAlarm, statistic: 'tm99' },
      saveUrl: cloudwatchApiUrls.alarm(ALARM_NAME),
      kept: { statistic: 'tm99' },
    },
    {
      stored: 'a log query with stats',
      alarm: createLogAlarm(ALARM_NAME, {
        threshold: 10,
        logQuery: createLogAlarmQuery({ queryString: 'stats count(*) by level' }),
      }),
      saveUrl: `/api/cloudwatch/log-alarms/${ALARM_NAME}`,
      kept: { queryString: 'stats count(*) by level' },
    },
  ])('should change the threshold and keep $stored', async ({ alarm, saveUrl, kept }) => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAlarmApi({
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
      [`PUT ${saveUrl}`]: { body: { alarm } },
    });
    renderApp(EDIT_PATH);
    const threshold = await screen.findByRole('textbox', { name: 'Threshold value' });

    // Act
    await user.clear(threshold);
    await user.type(threshold, '25');
    await goToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)).toEqual([
      expect.objectContaining({
        ...kept,
        threshold: 25,
        loaded: expect.objectContaining({ ...kept, threshold: 10 }) as unknown,
      }),
    ]);
  });

  it('should send the rule of a composite alarm as it is stored', async () => {
    // Arrange: the builder writes names in quotes
    const user = userEvent.setup();
    const saveUrl = `/api/cloudwatch/composite-alarms/${ALARM_NAME}`;
    const alarm = createCompositeAlarm(ALARM_NAME, { alarmRule: 'ALARM(orders)  OR OK(stock)' });
    const fetchMock = mockAlarmApi({
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm } },
      [`PUT ${saveUrl}`]: { body: { alarm } },
    });
    renderApp(EDIT_PATH);

    // Act
    await user.type(await screen.findByRole('textbox', { name: /Alarm description/ }), 'new');
    await user.click(screen.getByRole('button', { name: 'Update composite alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${ALARM_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', saveUrl)).toEqual([
      expect.objectContaining({
        description: 'new',
        alarmRule: alarm.alarmRule,
        loaded: expect.objectContaining({ alarmRule: alarm.alarmRule }) as unknown,
      }),
    ]);
  });
});

describe('saving an alarm without a change', () => {
  it.each(WIZARD_ALARMS)('should send nothing for an alarm on $kind', async (kind) => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAlarmApi({
      [cloudwatchApiUrls.alarm(ALARM_NAME)]: { body: { alarm: kind.alarm } },
    });
    renderApp(EDIT_PATH);

    // Act
    await goToReview(user);
    await user.click(await screen.findByRole('button', { name: 'Update alarm' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: ALARM_NAME })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', kind.saveUrl)).toEqual([]);
  });
});
