import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  mockApi,
  renderApp,
  type MockApiRequest,
} from '../../../test/test-utils';
import { cloudwatchApiUrls, createAlarm, TOPIC_ARN } from '../cloudwatch-test-data';
import { createCompositeAlarm } from './composite/composite-test-data';
import { createLogAlarm } from './log-alarms/log-alarm-test-data';

const LIST_PATH = '/cloudwatch/alarms';

const breachingAlarm = createAlarm('orders-latency', {
  state: 'ALARM',
  alarmActions: [TOPIC_ARN],
  evaluationPeriods: 3,
  datapointsToAlarm: 2,
});
const healthyAlarm = createAlarm('orders-errors', { metricName: 'Errors', threshold: 0 });
const newAlarm = createAlarm('orders-new', {
  state: 'INSUFFICIENT_DATA',
  comparisonOperator: 'LessThanOrEqualToThreshold',
});

function getRowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${name}`);
  }
  return row;
}

describe('AlarmListPage', () => {
  it('should list each alarm with its state, actions, last update and conditions', async () => {
    // Arrange
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, healthyAlarm, newAlarm] } },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'orders-latency' })).toHaveAttribute(
      'href',
      '/cloudwatch/alarms/orders-latency',
    );
    const breachingRow = within(getRowOf('orders-latency'));
    expect(breachingRow.getByText('In alarm')).toBeInTheDocument();
    expect(breachingRow.getByText('Actions enabled')).toBeInTheDocument();
    expect(breachingRow.getByText('2026-11-15 08:29:02')).toBeInTheDocument();
    expect(
      breachingRow.getByText('Latency > 10 for 2 datapoints within 15 minutes'),
    ).toBeInTheDocument();
    expect(within(getRowOf('orders-errors')).getByText('No actions')).toBeInTheDocument();
    expect(within(getRowOf('orders-new')).getByText('Insufficient data')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Alarms/ })).toHaveTextContent('(3)');
  });

  it('should show Type right after Name, as the spec orders the columns', async () => {
    // Arrange
    mockApi({ [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm] } } });

    // Act
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'orders-latency' });

    // Assert
    const table = screen.getByRole('table', { name: 'Alarms list view table' });
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent?.trim() ?? '')
      .filter((text) => text !== '');
    expect(headers).toEqual([
      'Name',
      'Type',
      'State',
      'Actions',
      'Actions muted',
      'Last state update (UTC)',
      'Conditions',
    ]);
  });

  it('should show the state counters in the side nav, linking to the filtered list', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, healthyAlarm, newAlarm] } },
    });
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'orders-latency' });
    const navigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    const alarmCounter = navigation.getByRole('img', { name: 'Number of alarms in alarm status' });

    // Act
    await user.click(alarmCounter);

    // Assert
    expect(alarmCounter.closest('a')).toHaveAttribute('href', '/cloudwatch/alarms?state=ALARM');
    expect(await screen.findByRole('heading', { level: 1, name: /Alarms/ })).toHaveTextContent(
      '(1)',
    );
    expect(screen.queryByRole('link', { name: 'orders-errors' })).not.toBeInTheDocument();
  });

  it('should show only the alarms in the state the URL names', async () => {
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, healthyAlarm, newAlarm] } },
    });

    renderApp(`${LIST_PATH}?state=OK`);

    expect(await screen.findByRole('link', { name: 'orders-errors' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'orders-latency' })).not.toBeInTheDocument();
  });

  it('should keep Actions and Clear selection disabled until an alarm is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm] } } });
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'orders-latency' });
    expect(screen.getByRole('button', { name: 'Actions', expanded: false })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'orders-latency is not selected' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Actions', expanded: false })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Clear selection' })).toBeEnabled();
  });

  it('should disable the actions of the selected alarms', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm] } },
      [`PUT ${cloudwatchApiUrls.alarm('orders-latency')}/actions-enabled`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await user.click(
      await screen.findByRole('checkbox', { name: 'orders-latency is not selected' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions', expanded: false }));
    await user.click(screen.getByRole('menuitem', { name: 'Disable actions' }));

    // Assert
    expect(await screen.findByText('Actions disabled for orders-latency.')).toBeInTheDocument();
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        `${cloudwatchApiUrls.alarm('orders-latency')}/actions-enabled`,
      ),
    ).toEqual([{ enabled: false }]);
  });

  it('should delete the selected alarms after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, healthyAlarm] } },
      [`DELETE ${cloudwatchApiUrls.alarm('orders-latency')}`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await user.click(
      await screen.findByRole('checkbox', { name: 'orders-latency is not selected' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions', expanded: false }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted alarm orders-latency.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'DELETE', cloudwatchApiUrls.alarm('orders-latency')),
    ).toHaveLength(1);
  });

  it('should show the empty state with a create button', async () => {
    mockApi({ [cloudwatchApiUrls.alarms]: { body: { alarms: [] } } });

    renderApp(LIST_PATH);

    expect(await screen.findByText('No alarms')).toBeInTheDocument();
    expect(screen.getByText('You have not created any alarms.')).toBeInTheDocument();
  });

  it('should show the alarm type and the mute rules that mute an alarm', async () => {
    // Arrange
    const composite = createCompositeAlarm('checkout-health');
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, composite] } },
      '/api/cloudwatch/muted-alarms': {
        body: { mutedAlarms: [{ alarmName: 'orders-latency', muteRuleNames: ['nightly'] }] },
      },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    await screen.findByRole('link', { name: 'checkout-health' });
    const compositeRow = within(getRowOf('checkout-health'));
    expect(compositeRow.getByText('Composite alarm')).toBeInTheDocument();
    expect(compositeRow.getByText('ALARM("orders-latency")')).toBeInTheDocument();
    const breachingRow = within(getRowOf('orders-latency'));
    expect(breachingRow.getByText('Metric alarm')).toBeInTheDocument();
    expect(breachingRow.getByText('Muted by nightly')).toBeInTheDocument();
  });

  it('should list log alarms with their query condition', async () => {
    // Arrange
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [createLogAlarm('orders-errors')] } },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    await screen.findByRole('link', { name: 'orders-errors' });
    const row = within(getRowOf('orders-errors'));
    expect(row.getByText('Log alarm')).toBeInTheDocument();
    expect(row.getByText('count(*) > 1 for 1 out of 2 query results')).toBeInTheDocument();
  });

  it('should delete a composite alarm before the alarm its rule uses', async () => {
    // Arrange
    const user = userEvent.setup();
    const composite = createCompositeAlarm('checkout-health');
    let isCompositeDeleted = false;
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, composite] } },
      [`DELETE ${cloudwatchApiUrls.alarm('orders-latency')}`]: () =>
        isCompositeDeleted
          ? { status: 204 }
          : {
              status: 409,
              body: errorBody('ResourceInUseException', 'A composite alarm uses it.'),
            },
      [`DELETE ${cloudwatchApiUrls.alarm('checkout-health')}`]: () => {
        isCompositeDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);
    await user.click(
      await screen.findByRole('checkbox', { name: 'orders-latency is not selected' }),
    );
    await user.click(screen.getByRole('checkbox', { name: 'checkout-health is not selected' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions', expanded: false }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted 2 alarms.')).toBeVisible();
    const deletes = fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(deletes.map(([path]) => String(path))).toEqual([
      cloudwatchApiUrls.alarm('checkout-health'),
      cloudwatchApiUrls.alarm('orders-latency'),
    ]);
  });

  it('should try an alarm again once the composite alarm using it is deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    const inner = createCompositeAlarm('checkout-health');
    const outer = createCompositeAlarm('site-health', { alarmRule: 'ALARM("checkout-health")' });
    let isOuterDeleted = false;
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [inner, outer] } },
      [`DELETE ${cloudwatchApiUrls.alarm('checkout-health')}`]: () =>
        isOuterDeleted
          ? { status: 204 }
          : { status: 409, body: errorBody('ResourceInUseException', 'In use.') },
      [`DELETE ${cloudwatchApiUrls.alarm('site-health')}`]: () => {
        isOuterDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);
    await user.click(
      await screen.findByRole('checkbox', { name: 'checkout-health is not selected' }),
    );
    await user.click(screen.getByRole('checkbox', { name: 'site-health is not selected' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions', expanded: false }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted 2 alarms.')).toBeVisible();
    const deletes = fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(deletes).toHaveLength(3);
  });

  it('should start a composite alarm from the selected alarms', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, healthyAlarm] } },
      [cloudwatchApiUrls.snsTopics]: { body: { topics: [] } },
    });
    renderApp(LIST_PATH);
    await user.click(
      await screen.findByRole('checkbox', { name: 'orders-errors is not selected' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create composite alarm' }));

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create composite alarm' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: /Condition 1: alarm/ })).toHaveTextContent(
      'orders-errors',
    );
  });

  it('should list and delete mute rules on the Mute rules tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const deleted: MockApiRequest[] = [];
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
      '/api/cloudwatch/alarm-mute-rules': {
        body: {
          muteRules: [
            {
              name: 'nightly',
              arn: 'arn:aws:cloudwatch:us-east-1:000000000000:alarm-mute-rule:nightly',
              status: 'ACTIVE',
              muteType: 'recurring',
              expireDate: null,
              lastUpdatedTimestamp: '2026-12-18T08:00:00.000Z',
            },
          ],
        },
      },
      'DELETE /api/cloudwatch/alarm-mute-rules/nightly': (request) => {
        deleted.push(request);
        return { status: 204 };
      },
    });
    renderApp(`${LIST_PATH}?tab=mute-rules`);
    expect(await screen.findByRole('link', { name: 'nightly' })).toHaveAttribute(
      'href',
      '/cloudwatch/alarm-mute-rules/nightly',
    );
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Recurring')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('radio', { name: /nightly/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Mute rule nightly was deleted.')).toBeVisible();
    expect(deleted).toHaveLength(1);
  });
});
