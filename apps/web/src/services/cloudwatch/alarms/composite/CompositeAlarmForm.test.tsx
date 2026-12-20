import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cloudwatchApiUrls, createAlarm, TOPIC_ARN } from '../../cloudwatch-test-data';
import { createCompositeAlarm } from './composite-test-data';

const COMPOSITE_URL = '/api/cloudwatch/composite-alarms';
const COMPOSITE_NAME = 'checkout-health';
const latency = createAlarm('orders-latency');
const errors = createAlarm('orders-errors');
const deploying = createAlarm('deploying');

/**
 * The SpaceBetween item an element sits in. A fragment inside a SpaceBetween is one item under
 * React 19, so fields that share an item lose their gaps.
 */
function spaceBetweenItemOf(element: HTMLElement): Element | null {
  return element.closest('div[class*="awsui_child_18582_"]');
}

function mockFormApi(createStatus = 201, createBody: unknown = undefined) {
  const composite = createCompositeAlarm(COMPOSITE_NAME);
  return mockApi({
    [cloudwatchApiUrls.alarms]: { body: { alarms: [latency, errors, deploying] } },
    [cloudwatchApiUrls.snsTopics]: { body: { topics: [{ name: 'alerts', arn: TOPIC_ARN }] } },
    [`POST ${COMPOSITE_URL}`]: {
      status: createStatus,
      body: createBody ?? { alarm: composite },
    },
    [cloudwatchApiUrls.alarm(COMPOSITE_NAME)]: { body: { alarm: composite } },
    [`${cloudwatchApiUrls.alarm(COMPOSITE_NAME)}/children`]: { body: { alarms: [latency] } },
  });
}

describe('CompositeAlarmForm', () => {
  it('should create a composite alarm from the selected alarms with a suppressor and tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFormApi();
    renderApp('/cloudwatch/alarms/create-composite?alarm=orders-latency&alarm=orders-errors');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create composite alarm' }),
    ).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: /Combine conditions/ }));
    await user.click(await screen.findByRole('option', { name: 'All conditions (AND)' }));
    await user.click(screen.getByRole('button', { name: /Condition 2: is or is not/ }));
    await user.click(await screen.findByRole('option', { name: 'is not' }));
    await user.click(screen.getByRole('button', { name: /Suppressor alarm/ }));
    await user.click(await screen.findByRole('option', { name: 'deploying' }));
    await user.type(screen.getByRole('textbox', { name: 'Alarm name' }), COMPOSITE_NAME);
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: /Key/ }), 'team');
    await user.click(screen.getByRole('button', { name: 'Create composite alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully created alarm ${COMPOSITE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', COMPOSITE_URL)).toEqual([
      {
        name: COMPOSITE_NAME,
        alarmRule: 'ALARM("orders-latency") AND NOT ALARM("orders-errors")',
        alarmActions: [],
        okActions: [],
        insufficientDataActions: [],
        actionsSuppressor: 'deploying',
        actionsSuppressorWaitPeriod: 120,
        actionsSuppressorExtensionPeriod: 60,
        tags: { team: '' },
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: COMPOSITE_NAME })).toBeVisible();
  });

  it('should keep a rule the builder cannot show in the rule editor', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockFormApi();
    renderApp('/cloudwatch/alarms/create-composite?alarm=orders-latency');
    await screen.findByRole('heading', { level: 1, name: 'Create composite alarm' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Rule editor' }));
    const rule = screen.getByRole('textbox', { name: 'Alarm rule' });
    expect(rule).toHaveValue('ALARM("orders-latency")');
    await user.clear(rule);
    await user.paste('(ALARM("orders-latency") OR ALARM("orders-errors")) AND TRUE');
    await user.click(screen.getByRole('button', { name: 'Rule builder' }));

    // Assert
    expect(screen.getByText(/Keep editing this rule as text/)).toBeVisible();
    await user.type(screen.getByRole('textbox', { name: 'Alarm name' }), COMPOSITE_NAME);
    await user.click(screen.getByRole('button', { name: 'Create composite alarm' }));
    await screen.findByText(`Successfully created alarm ${COMPOSITE_NAME}.`);
    expect(getRequestBodies(fetchMock, 'POST', COMPOSITE_URL)).toMatchObject([
      { alarmRule: '(ALARM("orders-latency") OR ALARM("orders-errors")) AND TRUE' },
    ]);
  });

  it('should show missing fields and the emulator refusal in plain words', async () => {
    // Arrange
    const user = userEvent.setup();
    mockFormApi(
      400,
      errorBody(
        'ValidationError',
        'Could not save the composite alarm as alarms [orders-gone] in the alarm rule do not exist',
      ),
    );
    renderApp('/cloudwatch/alarms/create-composite');
    await screen.findByRole('heading', { level: 1, name: 'Create composite alarm' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create composite alarm' }));

    // Assert
    expect(screen.getByText('Choose an alarm.')).toBeVisible();
    expect(screen.getByText('Enter an alarm name.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Condition 1: alarm/ }));
    await user.click(await screen.findByRole('option', { name: 'orders-latency' }));
    await user.type(screen.getByRole('textbox', { name: 'Alarm name' }), 'orders-latency');
    expect(
      screen.getByText('An alarm named orders-latency already exists. Enter another name.'),
    ).toBeVisible();
    await user.clear(screen.getByRole('textbox', { name: 'Alarm name' }));
    await user.type(screen.getByRole('textbox', { name: 'Alarm name' }), COMPOSITE_NAME);
    await user.click(screen.getByRole('button', { name: 'Create composite alarm' }));
    expect(await screen.findByText(/in the alarm rule do not exist/)).toBeVisible();
  });

  it('should edit a composite alarm in place, without the name or tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const composite = createCompositeAlarm(COMPOSITE_NAME, {
      alarmRule: 'ALARM("orders-latency") OR OK("orders-errors")',
      actionsSuppressor: 'deploying',
      actionsSuppressorWaitPeriod: 300,
      actionsSuppressorExtensionPeriod: 30,
      alarmActions: [TOPIC_ARN],
    });
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [latency, errors, deploying, composite] } },
      [cloudwatchApiUrls.alarm(COMPOSITE_NAME)]: { body: { alarm: composite } },
      [`${cloudwatchApiUrls.alarm(COMPOSITE_NAME)}/children`]: { body: { alarms: [] } },
      [`${cloudwatchApiUrls.alarm(COMPOSITE_NAME)}/history`]: { body: { items: [] } },
      [cloudwatchApiUrls.snsTopics]: { body: { topics: [{ name: 'alerts', arn: TOPIC_ARN }] } },
      [`PUT ${COMPOSITE_URL}/${COMPOSITE_NAME}`]: { body: { alarm: composite } },
    });
    renderApp(`/cloudwatch/alarms/${COMPOSITE_NAME}/edit`);
    expect(
      await screen.findByRole('heading', { level: 1, name: `Edit ${COMPOSITE_NAME}` }),
    ).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Alarm name' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Add new tag' })).not.toBeInTheDocument();

    // Act
    const wait = screen.getByRole('spinbutton', { name: 'Wait period' });
    await user.clear(wait);
    await user.type(wait, '600');
    await user.click(screen.getByRole('button', { name: 'Update composite alarm' }));

    // Assert
    expect(await screen.findByText(`Successfully updated alarm ${COMPOSITE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${COMPOSITE_URL}/${COMPOSITE_NAME}`)).toEqual([
      {
        alarmRule: 'ALARM("orders-latency") OR OK("orders-errors")',
        alarmActions: [TOPIC_ARN],
        okActions: [],
        insufficientDataActions: [],
        actionsSuppressor: 'deploying',
        actionsSuppressorWaitPeriod: 600,
        actionsSuppressorExtensionPeriod: 30,
      },
    ]);
    expect(screen.queryByRole('button', { name: 'Add EC2 action' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add Auto Scaling action' }),
    ).not.toBeInTheDocument();
  });

  it('should space the wait and extension periods apart, with grouped limits', async () => {
    // Arrange
    const composite = createCompositeAlarm(COMPOSITE_NAME, { actionsSuppressor: 'deploying' });
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [latency, errors, deploying, composite] } },
      [cloudwatchApiUrls.alarm(COMPOSITE_NAME)]: { body: { alarm: composite } },
      [`${cloudwatchApiUrls.alarm(COMPOSITE_NAME)}/children`]: { body: { alarms: [] } },
      [cloudwatchApiUrls.snsTopics]: { body: { topics: [] } },
    });

    // Act
    renderApp(`/cloudwatch/alarms/${COMPOSITE_NAME}/edit`);
    const wait = await screen.findByRole('spinbutton', { name: 'Wait period' });
    const extension = screen.getByRole('spinbutton', { name: 'Extension period' });

    // Assert
    const waitItem = spaceBetweenItemOf(wait);
    expect(waitItem).not.toBeNull();
    expect(spaceBetweenItemOf(extension)).not.toBe(waitItem);
    expect(screen.getAllByText('0 to 86,400 seconds.')).toHaveLength(2);
  });

  it('should open without a suppressor and without list key warnings', async () => {
    // Arrange
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockFormApi();

    // Act
    renderApp('/cloudwatch/alarms/create-composite?alarm=orders-latency');

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create composite alarm' }),
    ).toBeVisible();
    expect(screen.queryByRole('textbox', { name: 'Wait period' })).not.toBeInTheDocument();
    const keyWarnings = consoleError.mock.calls.filter((call) =>
      String(call[0]).includes('unique "key" prop'),
    );
    consoleError.mockRestore();
    expect(keyWarnings).toEqual([]);
  });
});
