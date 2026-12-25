import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cloudwatchApiUrls, createAlarm } from '../../cloudwatch-test-data';

const RULE_NAME = 'nightly';
const RULE_URL = `/api/cloudwatch/alarm-mute-rules/${RULE_NAME}`;
const RULE_PATH = `/cloudwatch/alarm-mute-rules/${RULE_NAME}`;

const storedRule = {
  name: RULE_NAME,
  arn: `arn:aws:cloudwatch:us-east-1:000000000000:alarm-mute-rule:${RULE_NAME}`,
  status: 'SCHEDULED',
  muteType: 'recurring',
  expireDate: null,
  lastUpdatedTimestamp: '2026-12-18T08:00:00.000Z',
  description: 'Nightly backup',
  expression: 'cron(0 2 * * *)',
  duration: 'PT2H',
  timezone: 'Europe/Athens',
  alarmNames: ['orders-latency'],
  startDate: '2030-01-01T00:00:00.000Z',
};

describe('EditMuteRulePage', () => {
  it('should open from the rule page with its settings and save every setting', async () => {
    // Arrange
    const user = userEvent.setup();
    const editedRule = { ...storedRule, description: null, duration: 'PT3H', startDate: null };
    const fetchMock = mockApi({
      [RULE_URL]: { body: { muteRule: storedRule } },
      [`PUT ${RULE_URL}`]: { body: { muteRule: editedRule } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [createAlarm('orders-latency')] } },
      '/api/cloudwatch/alarm-mute-rules': { body: { muteRules: [] } },
    });
    renderApp(RULE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: `Edit ${RULE_NAME}` }),
    ).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Cron expression' })).toHaveValue('0 2 * * *');

    // Act
    await user.clear(screen.getByRole('textbox', { name: /^Description/ }));
    const duration = screen.getByRole('spinbutton', { name: 'Duration' });
    await user.clear(duration);
    await user.type(duration, '3');
    await user.clear(screen.getByLabelText(/^Start date - optional: date/));
    await user.clear(screen.getByLabelText(/^Start date - optional: time/));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Successfully updated mute rule ${RULE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', RULE_URL)).toEqual([
      {
        expression: 'cron(0 2 * * *)',
        duration: 'PT3H',
        timezone: 'Europe/Athens',
        alarmNames: ['orders-latency'],
        loaded: {
          description: 'Nightly backup',
          expression: 'cron(0 2 * * *)',
          duration: 'PT2H',
          timezone: 'Europe/Athens',
          alarmNames: ['orders-latency'],
          startDate: storedRule.startDate,
        },
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: RULE_NAME })).toBeVisible();
  });

  it('should show a change made elsewhere and save over it on purpose', async () => {
    // Arrange: the user makes it a one-time rule, somebody else gave it an end
    const user = userEvent.setup();
    const changedRule = {
      ...storedRule,
      description: 'Changed elsewhere',
      expireDate: '2031-01-01T00:00:00.000Z',
    };
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [createAlarm('orders-latency')] } },
      '/api/cloudwatch/alarm-mute-rules': { body: { muteRules: [] } },
      ...changedElsewhere({
        read: `GET ${RULE_URL}`,
        save: `PUT ${RULE_URL}`,
        before: { muteRule: storedRule },
        after: { muteRule: changedRule },
        saved: { status: 200, body: { muteRule: changedRule } },
      }),
    });
    renderApp(`${RULE_PATH}/edit`);
    await user.click(await screen.findByRole('radio', { name: /One time/ }));
    await user.type(screen.getByLabelText(/^Mute starts at: date/), '2030/06/01');
    await user.type(screen.getByLabelText(/^Mute starts at: time/), '18:30:00');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText('The mute rule changed since you opened this page'),
    ).toBeVisible();
    expect(screen.getByRole('textbox', { name: /^Description/ })).toHaveValue('Changed elsewhere');
    expect(screen.getByRole('radio', { name: /One time/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Successfully updated mute rule ${RULE_NAME}.`)).toBeVisible();
    const [, second] = getRequestBodies(fetchMock, 'PUT', RULE_URL);
    expect(second).toEqual({
      description: 'Changed elsewhere',
      expression: 'at(2030-06-01T18:30)',
      duration: 'PT2H',
      timezone: 'Europe/Athens',
      alarmNames: ['orders-latency'],
      loaded: {
        description: 'Changed elsewhere',
        expression: 'cron(0 2 * * *)',
        duration: 'PT2H',
        timezone: 'Europe/Athens',
        alarmNames: ['orders-latency'],
        startDate: storedRule.startDate,
        expireDate: changedRule.expireDate,
      },
    });
  });

  it('should save the schedule with its time zone as the form shows them', async () => {
    // Arrange: the user picks another time zone, somebody else another hour and duration
    const user = userEvent.setup();
    const changedRule = { ...storedRule, expression: 'cron(0 5 * * *)', duration: 'PT30M' };
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [createAlarm('orders-latency')] } },
      '/api/cloudwatch/alarm-mute-rules': { body: { muteRules: [] } },
      ...changedElsewhere({
        read: `GET ${RULE_URL}`,
        save: `PUT ${RULE_URL}`,
        before: { muteRule: storedRule },
        after: { muteRule: changedRule },
        saved: { status: 200, body: { muteRule: changedRule } },
      }),
    });
    renderApp(`${RULE_PATH}/edit`);
    await user.click(await screen.findByRole('button', { name: /^Time zone/ }));
    await user.click(await screen.findByRole('option', { name: 'UTC' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Act
    expect(await screen.findByText('Cron expression: 0 5 * * *')).toBeVisible();
    expect(screen.getByText('Duration: 30 minutes')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Cron expression' })).toHaveValue('0 2 * * *');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText(`Successfully updated mute rule ${RULE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', RULE_URL)[1]).toMatchObject({
      expression: 'cron(0 2 * * *)',
      duration: 'PT2H',
      timezone: 'UTC',
      startDate: storedRule.startDate,
      loaded: {
        expression: 'cron(0 5 * * *)',
        duration: 'PT30M',
        timezone: 'Europe/Athens',
        startDate: storedRule.startDate,
      },
    });
  });

  it('should save another setting next to a stored duration that the form cannot show', async () => {
    // Arrange
    const user = userEvent.setup();
    const rule = { ...storedRule, duration: 'PT90S' };
    const fetchMock = mockApi({
      [RULE_URL]: { body: { muteRule: rule } },
      [`PUT ${RULE_URL}`]: { body: { muteRule: rule } },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [createAlarm('orders-latency')] } },
      '/api/cloudwatch/alarm-mute-rules': { body: { muteRules: [] } },
    });
    renderApp(`${RULE_PATH}/edit`);

    // Act
    await user.type(await screen.findByRole('textbox', { name: /^Description/ }), ' at night');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert: the duration goes back as it is stored
    expect(await screen.findByText(`Successfully updated mute rule ${RULE_NAME}.`)).toBeVisible();
    const [body] = getRequestBodies(fetchMock, 'PUT', RULE_URL) as [
      { duration: string; description: string; loaded: { duration: string } },
    ];
    expect(body.description).toBe('Nightly backup at night');
    expect([body.duration, body.loaded.duration]).toEqual(['PT90S', 'PT90S']);
  });

  it('should say when the rule does not exist', async () => {
    mockApi({
      [RULE_URL]: { status: 404, body: errorBody('ResourceNotFoundException', 'missing') },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    });

    renderApp(`${RULE_PATH}/edit`);

    expect(await screen.findByText('Mute rule not found')).toBeInTheDocument();
  });
});
