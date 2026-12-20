import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../../test/test-utils';
import { cloudwatchApiUrls, createAlarm } from '../../cloudwatch-test-data';

const RULE_URL = '/api/cloudwatch/alarm-mute-rules/deploy%20window';
const RULE_PATH = '/cloudwatch/alarm-mute-rules/deploy%20window';

const oneTimeRule = {
  name: 'deploy window',
  arn: 'arn:aws:cloudwatch:us-east-1:000000000000:alarm-mute-rule:deploy window',
  status: 'ACTIVE',
  muteType: 'one-time',
  expireDate: '2026-12-24T20:00:00.000Z',
  lastUpdatedTimestamp: '2026-12-18T08:00:00.000Z',
  description: 'Release 42',
  expression: 'at(2026-12-24T18:00)',
  duration: 'PT2H',
  timezone: 'Europe/Athens',
  alarmNames: ['orders-latency'],
  startDate: null,
};

describe('MuteRuleDetailPage', () => {
  it('should show the schedule and delete the rule', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [RULE_URL]: { body: { muteRule: oneTimeRule } },
      [`DELETE ${RULE_URL}`]: { status: 204 },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [createAlarm('orders-latency')] } },
      '/api/cloudwatch/alarm-mute-rules': { body: { muteRules: [] } },
    });
    renderApp(RULE_PATH);
    expect(await screen.findByRole('heading', { level: 1, name: 'deploy window' })).toBeVisible();
    expect(screen.getByText('at(2026-12-24T18:00)')).toBeInTheDocument();
    expect(screen.getByText('One time')).toBeInTheDocument();
    expect(screen.getByText('Europe/Athens')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'orders-latency' })).toHaveAttribute(
      'href',
      '/cloudwatch/alarms/orders-latency',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Mute rule deploy window was deleted.')).toBeVisible();
    expect(await screen.findByText('No mute rules')).toBeInTheDocument();
  });

  it('should say when the rule does not exist', async () => {
    mockApi({
      [RULE_URL]: { status: 404, body: errorBody('ResourceNotFoundException', 'missing') },
      [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    });

    renderApp(RULE_PATH);

    expect(await screen.findByText('Mute rule not found')).toBeInTheDocument();
  });
});
