import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { cloudwatchApiUrls, createAlarm } from '../../cloudwatch-test-data';

const MUTE_RULES_URL = '/api/cloudwatch/alarm-mute-rules';
const RULE_NAME = 'nightly';

const storedRule = {
  name: RULE_NAME,
  arn: `arn:aws:cloudwatch:us-east-1:000000000000:alarm-mute-rule:${RULE_NAME}`,
  status: 'SCHEDULED',
  muteType: 'recurring',
  expireDate: null,
  lastUpdatedTimestamp: '2026-12-18T08:00:00.000Z',
  description: null,
  expression: 'cron(0 2 * * *)',
  duration: 'PT2H',
  timezone: 'UTC',
  alarmNames: ['orders-latency', 'orders-gone'],
  startDate: null,
};

describe('CreateMuteRulePage', () => {
  it('should create a recurring rule for the chosen alarms and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [createAlarm('orders-latency')] } },
      [MUTE_RULES_URL]: { body: { muteRules: [] } },
      [`POST ${MUTE_RULES_URL}`]: { status: 201, body: { muteRule: storedRule } },
      [`${MUTE_RULES_URL}/${RULE_NAME}`]: { body: { muteRule: storedRule } },
    });
    renderApp('/cloudwatch/alarm-mute-rules/create');

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), RULE_NAME);
    await user.type(screen.getByRole('textbox', { name: 'Cron expression' }), '0 2 * * *');
    const duration = screen.getByRole('spinbutton', { name: 'Duration' });
    await user.clear(duration);
    await user.type(duration, '2');
    await user.click(screen.getByRole('button', { name: /Alarms/ }));
    await user.click(await screen.findByRole('option', { name: 'orders-latency' }));
    await user.click(screen.getByRole('button', { name: 'Create mute rule' }));

    // Assert
    expect(await screen.findByText(`Successfully created mute rule ${RULE_NAME}.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MUTE_RULES_URL)).toEqual([
      {
        name: RULE_NAME,
        expression: 'cron(0 2 * * *)',
        duration: 'PT2H',
        timezone: 'UTC',
        alarmNames: ['orders-latency'],
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: RULE_NAME })).toBeVisible();
    expect(screen.getByText('2 hours')).toBeInTheDocument();
    expect(screen.getByText('orders-gone (deleted)')).toBeInTheDocument();
  });

  it('should ask for the missing settings and show the emulator refusal', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [createAlarm('orders-latency')] } },
      [MUTE_RULES_URL]: { body: { muteRules: [] } },
      [`POST ${MUTE_RULES_URL}`]: {
        status: 400,
        body: errorBody(
          'InvalidParameterValueException',
          'The value Mars/Base for parameter Rule.Schedule.Timezone is invalid.',
        ),
      },
    });
    renderApp('/cloudwatch/alarm-mute-rules/create');

    // Act
    await user.click(await screen.findByRole('radio', { name: /One time/ }));
    await user.click(screen.getByRole('button', { name: 'Create mute rule' }));

    // Assert
    expect(screen.getByText('Enter a mute rule name.')).toBeVisible();
    expect(screen.getByText('Enter the date and time the mute starts.')).toBeVisible();
    expect(screen.getByText('Choose at least one alarm.')).toBeVisible();
    expect(screen.queryByText(/Start date/)).not.toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), RULE_NAME);
    fireEvent.change(screen.getByLabelText(/^Mute starts at: date/), {
      target: { value: '2026/12/24' },
    });
    fireEvent.change(screen.getByLabelText(/^Mute starts at: time/), {
      target: { value: '18:00:00' },
    });
    await user.click(screen.getByRole('button', { name: /Alarms/ }));
    await user.click(await screen.findByRole('option', { name: 'orders-latency' }));
    await user.click(screen.getByRole('button', { name: 'Create mute rule' }));
    expect(await screen.findByText(/Rule.Schedule.Timezone is invalid/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', MUTE_RULES_URL)).toMatchObject([
      { expression: 'at(2026-12-24T18:00)', duration: 'PT1H' },
    ]);
  });
});
