import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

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
          startDate: '2030-01-01T00:00:00Z',
        },
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: RULE_NAME })).toBeVisible();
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
